import express from 'express';
import path from 'path';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { 
  GameState, Card, Player, Play, ClientMessage, ServerMessage, GameRules, ChatMessage
} from './src/types';
import { 
  createDeck, shuffle, sortCards, getCardStrength, analyzePlay, isValidPlay, checkShibari, getBotAction
} from './src/gameEngine';

const PORT = 3000;
const app = express();
const server = http.createServer(app);

// In-memory room manager
interface ActiveRoom {
  state: GameState;
  rules: GameRules;
  sockets: Map<string, WebSocket>; // Map playerId -> socket
  aiTimeoutId: NodeJS.Timeout | null;
}

const rooms = new Map<string, ActiveRoom>();

// Generate a random room code
function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No confusing 1, 0, I, O
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Default game rules
const defaultRules: GameRules = {
  yagiri8: true,
  revolution4: true,
  shibari: true,
  spade3Return: true,
  miyakoOchi: true,
};

// Initial state for a room
function createInitialRoomState(roomCode: string): GameState {
  return {
    roomCode,
    status: 'lobby',
    players: [],
    activeTrick: {
      plays: [],
      lastPlay: null,
      suitRestriction: null,
      isShibariActive: false,
    },
    turnIndex: 0,
    revolution: false,
    matchCount: 0,
    winnerOrder: [],
    exchange: null,
    logs: ['ルームが作成されました。'],
    chat: [],
  };
}

// Add system message to chat log
function systemChat(room: ActiveRoom, text: string) {
  const msg: ChatMessage = {
    id: `sys_${Date.now()}_${Math.random()}`,
    playerId: 'system',
    playerName: '📣 システム',
    text,
    timestamp: Date.now(),
  };
  room.state.chat.push(msg);
  if (room.state.chat.length > 50) {
    room.state.chat.shift();
  }
}

// Broadcast to room
function broadcastToRoom(room: ActiveRoom) {
  const stateJson = JSON.stringify(room.state);
  room.sockets.forEach((socket, playerId) => {
    if (socket.readyState === WebSocket.OPEN) {
      const msg: ServerMessage = {
        type: 'room_state',
        state: room.state,
        yourPlayerId: playerId,
      };
      socket.send(JSON.stringify(msg));
    }
  });
}

// Helper to update card count of players for generic state leaks
function stripSensitiveData(state: GameState, forPlayerId: string): GameState {
  return {
    ...state,
    players: state.players.map(p => {
      if (p.id === forPlayerId) {
        return p; 
      } else {
        // Hide card details from other players to prevent client-side inspection cheats!
        return {
          ...p,
          cards: p.cards.map(() => ({ id: 'hidden', suit: 'spades', value: 0, rankLabel: '?' })),
        };
      }
    })
  };
}

// Check if trick-clearing, turn transfers, or game ending conditions are met
function checkTrickAndTurnProgression(room: ActiveRoom) {
  const { state } = room;

  // Let's check how many active (non-passed, non-completed) players are left in the current trick
  const activeCount = state.players.filter(p => !p.isPass && p.cards.length > 0).length;

  if (activeCount <= 1) {
    // Current trick is over! The last person who played a card wins the trick and gets next turn
    let winnerId: string | null = null;
    if (state.activeTrick.plays.length > 0) {
      winnerId = state.activeTrick.plays[state.activeTrick.plays.length - 1].playerId;
    }

    // Clear board
    state.activeTrick.plays = [];
    state.activeTrick.lastPlay = null;
    state.activeTrick.suitRestriction = null;
    state.activeTrick.isShibariActive = false;

    // Reset pass status
    state.players.forEach(p => {
      p.isPass = false;
    });

    state.logs.push('場が流れました。新しいターンが始まります。');

    if (winnerId) {
      const winnerIndex = state.players.findIndex(p => p.id === winnerId);
      if (winnerIndex !== -1) {
        // If the trick winner has finished, turn goes to the next active player
        if (state.players[winnerIndex].cards.length === 0) {
          findNextTurnIndex(room, winnerIndex);
        } else {
          state.turnIndex = winnerIndex;
        }
      }
    } else {
      findNextTurnIndex(room, state.turnIndex);
    }
    
    state.logs.push(`${state.players[state.turnIndex].name} の番です。`);
  } else {
    // Move to next player in trick who hasn't passed and still has cards
    findNextTurnIndex(room, state.turnIndex);
  }
}

// Advance turn index to the next player who is actively participating
function findNextTurnIndex(room: ActiveRoom, startIndex: number) {
  const { state } = room;
  let idx = (startIndex + 1) % state.players.length;
  
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[idx];
    if (!p.isPass && p.cards.length > 0) {
      state.turnIndex = idx;
      return;
    }
    idx = (idx + 1) % state.players.length;
  }
}

// Trigger AI player move
function triggerAIIfNeeded(room: ActiveRoom) {
  if (room.state.status !== 'playing') {
    // If we've got any timers, clear them
    if (room.aiTimeoutId) {
      clearTimeout(room.aiTimeoutId);
      room.aiTimeoutId = null;
    }
    return;
  }

  const activePlayer = room.state.players[room.state.turnIndex];
  if (activePlayer && activePlayer.isAI && room.state.status === 'playing') {
    if (room.aiTimeoutId) {
      clearTimeout(room.aiTimeoutId);
    }

    room.aiTimeoutId = setTimeout(() => {
      executeAITurn(room);
    }, 1500) as any;
  }
}

// Check if any player has finished all cards
function checkPlayerFinishing(room: ActiveRoom, playerId: string) {
  const { state } = room;
  const player = state.players.find(p => p.id === playerId);
  if (!player) return;

  if (player.cards.length === 0 && player.finishedRank === null) {
    const finishedCount = state.players.filter(p => p.finishedRank !== null).length;
    const position = finishedCount + 1;
    player.finishedRank = position;
    state.winnerOrder.push(player.id);
    state.logs.push(`🏆 ${player.name} が ${position}等 であがりました！`);
    systemChat(room, `${player.name} が ${position}等 でフィニッシュ！`);

    // Miyako Ochi rule check
    if (room.rules.miyakoOchi && player.rank === 'daifugo' && position > 1) {
      // Miyako Ochi triggered! The current Daifugo failed to lock 1st position
      state.logs.push(`💥 都落ち！${player.name}（大富豪）が1位を獲得できなかったため、最下位（大貧民）に転落します！`);
      systemChat(room, `都落ち！${player.name} が大貧民に転落！`);
      
      const dfPlayer = state.players.find(p => p.id === player.id);
      if (dfPlayer) {
        dfPlayer.finishedRank = 4; // Force 4th
      }
    }

    // Check if game is completely ended: Only 1 player remains with cards
    const remainingCount = state.players.filter(p => p.cards.length > 0).length;
    if (remainingCount <= 1) {
      // Assign last place to the last active player
      const loser = state.players.find(p => p.cards.length > 0);
      if (loser) {
        const lastPos = state.players.length;
        loser.finishedRank = lastPos;
        state.winnerOrder.push(loser.id);
        state.logs.push(`💀 ${loser.name} が ${lastPos}等（最下位）となりました。`);
      }

      endRound(room);
    }
  }
}

// Play cards logic (called by either human player or AI bot)
function handlePlayAction(room: ActiveRoom, playerId: string, cardsPlayed: Card[]): boolean {
  const { state } = room;
  const player = state.players.find(p => p.id === playerId);
  if (!player) return false;

  // Validate play
  const validation = isValidPlay(
    cardsPlayed, 
    state.activeTrick.lastPlay, 
    state.revolution, 
    state.activeTrick.suitRestriction, 
    room.rules
  );

  if (!validation.valid || !validation.playAnalysis) {
    return false;
  }

  const analysis = validation.playAnalysis;

  // Remove cards from player's hand
  const playedIds = cardsPlayed.map(c => c.id);
  player.cards = player.cards.filter(c => !playedIds.includes(c.id));
  player.cardCount = player.cards.length;

  // Write new play to trick
  const play: Play = {
    playerId: player.id,
    playerName: player.name,
    cards: cardsPlayed,
    type: analysis.type,
    value: analysis.value,
    isJokerWild: analysis.isJokerWild,
  };

  // Check for Shibari (Suit Restriction)
  if (room.rules.shibari && state.activeTrick.lastPlay) {
    const restrict = checkShibari(cardsPlayed, state.activeTrick.lastPlay.cards);
    if (restrict) {
      state.activeTrick.suitRestriction = restrict;
      if (!state.activeTrick.isShibariActive) {
        state.activeTrick.isShibariActive = true;
        state.logs.push(`🔒 スートが【縛り】になりました！`);
        systemChat(room, `スートが【縛り】（${restrict.map(s => getSuitSymbolText(s)).join(', ')}）になりました！`);
      }
    }
  }

  state.activeTrick.plays.push(play);
  state.activeTrick.lastPlay = play;

  state.logs.push(`${player.name} が ${cardsPlayed.map(c => `${getSuitSymbolText(c.suit)}${c.rankLabel}`).join(', ')} をプレイしました。`);

  // Rule 1: Revolution check
  if (room.rules.revolution4 && analysis.type === 'quad') {
    state.revolution = !state.revolution;
    state.logs.push(`🌀 革命発生！カードの強弱が逆転しました！`);
    systemChat(room, `🌀 【革命】が発生し、カードの強さが逆転しました！`);
  }

  // Check if player has finished
  checkPlayerFinishing(room, player.id);

  if (state.status === 'ended') {
    return true;
  }

  // Rule 2: 8-giri (8-cutting) check
  const isEightCut = room.rules.yagiri8 && cardsPlayed.some(c => c.value === 8);
  if (isEightCut) {
    state.logs.push(`✂️ 8切り！ターンが流れて再度 ${player.name} から開始します。`);
    systemChat(room, `✂️ 8切りが発動しました！`);

    // Reset board
    state.activeTrick.plays = [];
    state.activeTrick.lastPlay = null;
    state.activeTrick.suitRestriction = null;
    state.activeTrick.isShibariActive = false;

    // Reset pass status
    state.players.forEach(p => {
      p.isPass = false;
    });

    // Turn stays on this player
    const playerIndex = state.players.findIndex(p => p.id === player.id);
    if (playerIndex !== -1) {
      if (state.players[playerIndex].cards.length === 0) {
        // Find next active index if player has finished on their 8-cut
        findNextTurnIndex(room, playerIndex);
      } else {
        state.turnIndex = playerIndex;
      }
    }
  } else {
    // Normal trick/turn progression
    checkTrickAndTurnProgression(room);
  }

  return true;
}

// Convert suit code to Japanese text
function getSuitSymbolText(suit: string): string {
  const dict: Record<string, string> = {
    spades: '♠️',
    hearts: '♥️',
    diamonds: '♦️',
    clubs: '♣️',
    joker: '🃏'
  };
  return dict[suit] || '';
}

// Execute turn for AI bot player
function executeAITurn(room: ActiveRoom) {
  const { state } = room;
  const activePlayer = state.players[state.turnIndex];
  if (!activePlayer || !activePlayer.isAI || state.status !== 'playing') return;

  const botAction = getBotAction(
    activePlayer.cards,
    state.activeTrick.lastPlay,
    state.revolution,
    state.activeTrick.suitRestriction,
    room.rules
  );

  if (botAction && botAction.length > 0) {
    handlePlayAction(room, activePlayer.id, botAction);
  } else {
    // AI passes
    activePlayer.isPass = true;
    state.logs.push(`${activePlayer.name} はパス。`);
    checkTrickAndTurnProgression(room);
  }

  broadcastToRoom(room);
  
  // Trigger next AI block
  triggerAIIfNeeded(room);
}

// End the active round
function endRound(room: ActiveRoom) {
  const { state } = room;
  state.status = 'ended';
  state.logs.push(`🏁 ラウンドが終了しました！`);
  systemChat(room, `🏁 ラウンドが終了しました！結果：` + state.players.map(p => `${p.name}: ${p.finishedRank}位`).join(' / '));

  // Auto clean AI timers
  if (room.aiTimeoutId) {
    clearTimeout(room.aiTimeoutId);
    room.aiTimeoutId = null;
  }
}

// Kickstart a fresh game round
function initNewRound(room: ActiveRoom) {
  const { state } = room;
  state.matchCount += 1;
  state.revolution = false;
  state.winnerOrder = [];
  
  // Clear active trick
  state.activeTrick = {
    plays: [],
    lastPlay: null,
    suitRestriction: null,
    isShibariActive: false,
  };

  // Convert finished ranks of current round into ranks for the next round
  if (state.matchCount > 1) {
    state.players.forEach(p => {
      if (p.finishedRank === 1) p.rank = 'daifugo';
      else if (p.finishedRank === 2) p.rank = 'fugo';
      else if (p.finishedRank === 3) p.rank = 'himin';
      else if (p.finishedRank === 4) p.rank = 'daihimin';
      else p.rank = 'heimin'; // fallback
      
      p.finishedRank = null;
      p.isPass = false;
    });
  } else {
    // First round, all are Heimin
    state.players.forEach(p => {
      p.rank = 'heimin';
      p.finishedRank = null;
      p.isPass = false;
    });
  }

  // Create a beautiful deck and shuffle
  const deck = shuffle(createDeck());

  // Deal cards as evenly as possible to exactly 4 players
  const hands: Card[][] = [[], [], [], []];
  deck.forEach((card, i) => {
    hands[i % 4].push(card);
  });

  state.players.forEach((player, i) => {
    player.cards = sortCards(hands[i]);
    player.cardCount = player.cards.length;
  });

  state.logs.push(`🎲 ラウンド ${state.matchCount} のカードが配られました！`);

  // Is this the first round? If so, no card exchange occurs! Diamond 3 starts
  if (state.matchCount === 1) {
    state.status = 'playing';
    state.exchange = null;

    // Find the player with Clover/Diamonds 3 (usually Diamonds 3)
    let startIndex = 0;
    state.players.forEach((p, idx) => {
      if (p.cards.some(c => c.suit === 'diamonds' && c.value === 3)) {
        startIndex = idx;
      }
    });

    state.turnIndex = startIndex;
    state.logs.push(`♦️3を持つ ${state.players[startIndex].name} からゲームを開始します。`);
    systemChat(room, `♦️3を持つ ${state.players[startIndex].name} から開始です！`);
    
    // Auto-trigger AI if starting player is bot
    triggerAIIfNeeded(room);
  } else {
    // Subsequent rounds: CARD EXCHANGE
    state.status = 'exchanging';
    
    // Prepare structures
    state.exchange = {
      daifugoSubmitted: false,
      daifugoCards: [],
      fugoSubmitted: false,
      fugoCards: [],
      poorToRichTransferred: false,
    };

    // Auto-transfer of strongest cards from poor players
    const daifugo = state.players.find(p => p.rank === 'daifugo');
    const fugo = state.players.find(p => p.rank === 'fugo');
    const himin = state.players.find(p => p.rank === 'himin');
    const daihimin = state.players.find(p => p.rank === 'daihimin');

    if (daihimin && daifugo) {
      // Daihimin gives 2 strongest cards to Daifugo automatically
      // Sort hand descending strength
      const sortedDaihimin = [...daihimin.cards].sort((a, b) => getCardStrength(b, false) - getCardStrength(a, false));
      const strongestTwo = sortedDaihimin.slice(0, 2);
      
      // Remove from Daihimin
      const stIds = strongestTwo.map(c => c.id);
      daihimin.cards = daihimin.cards.filter(c => !stIds.includes(c.id));
      daihimin.cardCount = daihimin.cards.length;

      // Add to Daifugo
      daifugo.cards = sortCards([...daifugo.cards, ...strongestTwo]);
      daifugo.cardCount = daifugo.cards.length;

      state.logs.push(`💼 大貧民（${daihimin.name}）の最強カード2枚（${strongestTwo.map(c => `${getSuitSymbolText(c.suit)}${c.rankLabel}`).join(', ')}）が大富豪（${daifugo.name}）に贈られました。`);
    }

    if (himin && fugo) {
      // Himin gives 1 strongest card to Fugo automatically
      const sortedHimin = [...himin.cards].sort((a, b) => getCardStrength(b, false) - getCardStrength(a, false));
      const strongestOne = sortedHimin.slice(0, 1);
      
      const stIds = strongestOne.map(c => c.id);
      himin.cards = himin.cards.filter(c => !stIds.includes(c.id));
      himin.cardCount = himin.cards.length;

      fugo.cards = sortCards([...fugo.cards, ...strongestOne]);
      fugo.cardCount = fugo.cards.length;

      state.logs.push(`💼 貧民（${himin.name}）の最強カード1枚（${strongestOne.map(c => `${getSuitSymbolText(c.suit)}${c.rankLabel}`).join(', ')}）が富豪（${fugo.name}）に贈られました。`);
    }

    state.exchange.poorToRichTransferred = true;

    // Rich players now need to hand-select cards to give back.
    // If the Rich player is an AI, do it immediately automatically!
    if (daifugo && daifugo.isAI) {
      // AI chooses their 2 weakest normal cards (no high values, no jokers)
      const weakCards = chooseWeakestCards(daifugo.cards, 2);
      executeExchange(room, daifugo.id, weakCards);
    }

    if (fugo && fugo.isAI) {
      const weakCards = chooseWeakestCards(fugo.cards, 1);
      executeExchange(room, fugo.id, weakCards);
    }

    checkExchangesCompleted(room);
  }
}

// Select weakest cards to trade
function chooseWeakestCards(hand: Card[], count: number): Card[] {
  // Sort cards ascending by strength
  const normalCards = hand.filter(c => c.suit !== 'joker' && c.value !== 2 && c.value !== 8);
  const leftover = hand.filter(c => !normalCards.includes(c));
  const sorted = [...normalCards].sort((a, b) => getCardStrength(a, false) - getCardStrength(b, false));
  const finalPool = [...sorted, ...leftover];
  return finalPool.slice(0, count);
}

// Carry out a player's return-exchange choice
function executeExchange(room: ActiveRoom, playerId: string, chosenCards: Card[]) {
  const { state } = room;
  if (!state.exchange) return;

  const player = state.players.find(p => p.id === playerId);
  if (!player) return;

  const chosenIds = chosenCards.map(c => c.id);
  
  if (player.rank === 'daifugo') {
    state.exchange.daifugoCards = chosenCards;
    state.exchange.daifugoSubmitted = true;
    // Strip from Daifugo
    player.cards = player.cards.filter(c => !chosenIds.includes(c.id));
    player.cardCount = player.cards.length;
    state.logs.push(`🔄 大富豪（${player.name}）がカード2枚を提出しました。`);
  } else if (player.rank === 'fugo') {
    state.exchange.fugoCards = chosenCards;
    state.exchange.fugoSubmitted = true;
    player.cards = player.cards.filter(c => !chosenIds.includes(c.id));
    player.cardCount = player.cards.length;
    state.logs.push(`🔄 富豪（${player.name}）がカード1枚を提出しました。`);
  }
}

// Complete trade if everyone submitted
function checkExchangesCompleted(room: ActiveRoom) {
  const { state } = room;
  if (!state.exchange) return;

  // Realize if exchange is complete (or mock rich AI finished automatically)
  const df = state.players.find(p => p.rank === 'daifugo');
  const fg = state.players.find(p => p.rank === 'fugo');

  const dfNeed = df ? !state.exchange.daifugoSubmitted : false;
  const fgNeed = fg ? !state.exchange.fugoSubmitted : false;

  if (!dfNeed && !fgNeed) {
    // Both submitted! Hand them to the poor players
    const daihimin = state.players.find(p => p.rank === 'daihimin');
    const himin = state.players.find(p => p.rank === 'himin');

    if (daihimin && state.exchange.daifugoCards.length > 0) {
      daihimin.cards = sortCards([...daihimin.cards, ...state.exchange.daifugoCards]);
      daihimin.cardCount = daihimin.cards.length;
      state.logs.push(`🎁 大富豪から大貧民（${daihimin.name}）にカードが受け渡されました。`);
    }

    if (himin && state.exchange.fugoCards.length > 0) {
      himin.cards = sortCards([...himin.cards, ...state.exchange.fugoCards]);
      himin.cardCount = himin.cards.length;
      state.logs.push(`🎁 富豪から貧民（${himin.name}）にカードが受け渡されました。`);
    }

    state.status = 'playing';
    state.exchange = null;
    state.logs.push(`⚔️ カード交換が完了しました！ゲームを開始します。`);
    systemChat(room, `⚔️ カード交換完了！新たなマッチがスタートしました。`);

    // In subsequent games, Daihimin (lowest rank) usually plays first
    const daihiminIndex = state.players.findIndex(p => p.rank === 'daihimin');
    state.turnIndex = daihiminIndex !== -1 ? daihiminIndex : 0;
    
    state.logs.push(`${state.players[state.turnIndex].name} のターンです。`);

    triggerAIIfNeeded(room);
  }
}

// WebSocket connection setup
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

wss.on('connection', (ws: WebSocket) => {
  let connectedPlayerId: string | null = null;
  let connectedRoomCode: string | null = null;

  ws.on('message', (messageStr: string) => {
    try {
      const message = JSON.parse(messageStr) as ClientMessage;
      
      switch (message.type) {
        case 'join': {
          const { playerName, playerId } = message;
          let { roomCode } = message;

          roomCode = roomCode.trim().toUpperCase();
          if (!roomCode) {
            roomCode = generateRoomCode();
          }

          let room = rooms.get(roomCode);
          if (!room) {
            room = {
              state: createInitialRoomState(roomCode),
              rules: { ...defaultRules },
              sockets: new Map(),
              aiTimeoutId: null,
            };
            rooms.set(roomCode, room);
          }

          // Generate or use user's custom persistent playerId
          const resolvedPlayerId = playerId || `usr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          connectedPlayerId = resolvedPlayerId;
          connectedRoomCode = roomCode;

          // Register player
          let player = room.state.players.find(p => p.id === resolvedPlayerId);
          if (!player) {
            // If lobby is already full (max 4 human/AI slots in play), reject
            const humanAndAiCount = room.state.players.length;
            if (humanAndAiCount >= 4) {
              ws.send(JSON.stringify({ type: 'error', message: 'このルームは満員です。最大4名までプレイできます。' }));
              return;
            }

            player = {
              id: resolvedPlayerId,
              name: playerName.trim().substring(0, 12) || `プレイヤー`,
              isAI: false,
              isOnline: true,
              isReady: false,
              isPass: false,
              rank: 'heimin',
              finishedRank: null,
              cards: [],
              cardCount: 0,
            };
            room.state.players.push(player);
            room.state.logs.push(`👥 ${player.name} が入室しました。`);
            systemChat(room, `${player.name} が入室しました。`);
          } else {
            // Reconnecting
            player.isOnline = true;
            room.state.logs.push(`🌐 ${player.name} が再接続しました。`);
          }

          // Map socket
          room.sockets.set(resolvedPlayerId, ws);

          // Return room state
          broadcastToRoom(room);
          break;
        }

        case 'start_game': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room) return;

          // Guard: Only first player (host) can click start
          if (room.state.players[0]?.id !== connectedPlayerId) {
            ws.send(JSON.stringify({ type: 'error', message: 'ゲームを開始できるのはホスト（最初に入室したプレイヤー）だけです。' }));
            return;
          }

          // Ensure 4 players by adding AIs if needed
          const currentCount = room.state.players.length;
          if (currentCount < 4) {
            const botNames = ['AI・ハチ公', 'AI・コジロー', 'AI・小百合', 'AI・ベンケイ'];
            let nameIdx = 0;
            for (let i = currentCount; i < 4; i++) {
              const botId = `bot_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
              const botName = botNames[nameIdx] || `AIロボ_${i}`;
              room.state.players.push({
                id: botId,
                name: botName,
                isAI: true,
                isOnline: true,
                isReady: true,
                isPass: false,
                rank: 'heimin',
                finishedRank: null,
                cards: [],
                cardCount: 0,
              });
              nameIdx++;
            }
          }

          // Start game
          room.state.matchCount = 0;
          initNewRound(room);
          broadcastToRoom(room);
          break;
        }

        case 'play_cards': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room || room.state.status !== 'playing') return;

          // Guard: check turn
          const activePlayer = room.state.players[room.state.turnIndex];
          if (activePlayer.id !== connectedPlayerId) {
            ws.send(JSON.stringify({ type: 'error', message: 'あなたの手番ではありません。' }));
            return;
          }

          // Assemble cards and play
          const playerHand = activePlayer.cards;
          const selectedCards = playerHand.filter(c => message.cardIds.includes(c.id));

          // Run evaluation
          const success = handlePlayAction(room, connectedPlayerId, selectedCards);
          if (!success) {
            ws.send(JSON.stringify({ type: 'error', message: 'カードが場と一致しないか、強さが足りません。' }));
            return;
          }

          broadcastToRoom(room);
          triggerAIIfNeeded(room);
          break;
        }

        case 'pass': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room || room.state.status !== 'playing') return;

          const activePlayer = room.state.players[room.state.turnIndex];
          if (activePlayer.id !== connectedPlayerId) {
            ws.send(JSON.stringify({ type: 'error', message: 'あなたの手番ではありません。' }));
            return;
          }

          // Pass logic
          activePlayer.isPass = true;
          room.state.logs.push(`${activePlayer.name} はパスしました。`);

          checkTrickAndTurnProgression(room);
          broadcastToRoom(room);
          triggerAIIfNeeded(room);
          break;
        }

        case 'submit_exchange': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room || room.state.status !== 'exchanging' || !room.state.exchange) return;

          const player = room.state.players.find(p => p.id === connectedPlayerId);
          if (!player) return;

          const chosenCards = player.cards.filter(c => message.cardIds.includes(c.id));
          
          // Verify count
          const expectedCount = player.rank === 'daifugo' ? 2 : player.rank === 'fugo' ? 1 : 0;
          if (chosenCards.length !== expectedCount) {
            ws.send(JSON.stringify({ type: 'error', message: `返却するカードを ${expectedCount}枚 選択してください。` }));
            return;
          }

          executeExchange(room, connectedPlayerId, chosenCards);
          checkExchangesCompleted(room);
          broadcastToRoom(room);
          break;
        }

        case 'send_chat': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room) return;

          const player = room.state.players.find(p => p.id === connectedPlayerId);
          if (!player) return;

          const text = message.text.trim().substring(0, 100);
          if (text) {
            const chatMsg: ChatMessage = {
              id: `chat_${Date.now()}_${Math.random()}`,
              playerId: player.id,
              playerName: player.name,
              text,
              timestamp: Date.now(),
            };
            room.state.chat.push(chatMsg);
            if (room.state.chat.length > 50) {
              room.state.chat.shift();
            }
            broadcastToRoom(room);
          }
          break;
        }

        case 'restart_lobby': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room) return;

          // Only room creator can trigger restart
          if (room.state.players[0]?.id !== connectedPlayerId) {
            ws.send(JSON.stringify({ type: 'error', message: 'ゲームのリセットを実行できるのはホストのみです。' }));
            return;
          }

          // Reset all except original joins
          const playersToKeep = room.state.players.filter(p => !p.isAI);
          playersToKeep.forEach(p => {
            p.cards = [];
            p.cardCount = 0;
            p.finishedRank = null;
            p.isPass = false;
            p.rank = 'heimin';
          });

          room.state.players = playersToKeep;
          room.state.status = 'lobby';
          room.state.logs = ['ゲームがホストによりリセットされました。'];
          room.state.activeTrick = {
            plays: [],
            lastPlay: null,
            suitRestriction: null,
            isShibariActive: false,
          };
          room.state.exchange = null;

          if (room.aiTimeoutId) {
            clearTimeout(room.aiTimeoutId);
            room.aiTimeoutId = null;
          }

          systemChat(room, `ゲームがホストによってリセットされました。`);
          broadcastToRoom(room);
          break;
        }

        case 'add_ai': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room) return;

          if (room.state.players[0]?.id !== connectedPlayerId) {
            ws.send(JSON.stringify({ type: 'error', message: 'AIを追加できるのはホストのみです。' }));
            return;
          }

          if (room.state.players.length >= 4) {
            ws.send(JSON.stringify({ type: 'error', message: 'プレイヤー枠が満員です（最大4枠）。' }));
            return;
          }

          const botNames = ['AI・ハチ公', 'AI・コジロー', 'AI・小百合', 'AI・ベンケイ'];
          const currentAIs = room.state.players.filter(p => p.isAI).length;
          const botName = botNames[currentAIs] || `AIロボ_${room.state.players.length}`;

          const botId = `bot_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
          room.state.players.push({
            id: botId,
            name: botName,
            isAI: true,
            isOnline: true,
            isReady: true,
            isPass: false,
            rank: 'heimin',
            finishedRank: null,
            cards: [],
            cardCount: 0,
          });

          room.state.logs.push(`🤖 AIボット（${botName}）が追加されました。`);
          broadcastToRoom(room);
          break;
        }

        case 'remove_ai': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room) return;

          if (room.state.players[0]?.id !== connectedPlayerId) {
            ws.send(JSON.stringify({ type: 'error', message: 'AIを除去できるのはホストのみです。' }));
            return;
          }

          room.state.players = room.state.players.filter(p => p.id !== message.playerId);
          room.state.logs.push(`🤖 AIボットが退室しました。`);
          broadcastToRoom(room);
          break;
        }

        case 'change_rules': {
          if (!connectedRoomCode || !connectedPlayerId) return;
          const room = rooms.get(connectedRoomCode);
          if (!room) return;

          if (room.state.players[0]?.id !== connectedPlayerId) return;

          room.rules = {
            ...room.rules,
            ...message.rules,
          };
          systemChat(room, `設定（ルール）が変更されました。`);
          broadcastToRoom(room);
          break;
        }
      }
    } catch (e) {
      console.error('Error processing socket message:', e);
    }
  });

  ws.on('close', () => {
    if (connectedRoomCode && connectedPlayerId) {
      const room = rooms.get(connectedRoomCode);
      if (room) {
        const player = room.state.players.find(p => p.id === connectedPlayerId);
        if (player) {
          player.isOnline = false;
          room.state.logs.push(`📡 ${player.name} が切断しました。`);
          room.sockets.delete(connectedPlayerId);

          // If all humans are gone, garbage collect the room after 10 seconds to save server memory
          const activeHumans = room.state.players.filter(p => !p.isAI && p.isOnline).length;
          if (activeHumans === 0) {
            setTimeout(() => {
              const checkRoom = rooms.get(connectedRoomCode!);
              if (checkRoom) {
                const recheckHumans = checkRoom.state.players.filter(p => !p.isAI && p.isOnline).length;
                if (recheckHumans === 0) {
                  // Clean up timers
                  if (checkRoom.aiTimeoutId) {
                    clearTimeout(checkRoom.aiTimeoutId);
                  }
                  rooms.delete(connectedRoomCode!);
                  console.log(`[GC] Cleaned up room ${connectedRoomCode}`);
                }
              }
            }, 10000);
          } else {
            broadcastToRoom(room);
          }
        }
      }
    }
  });
});

// Serve static elements and integrate Vite middleware
async function startServer() {
  // Vite integration
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production static serving
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server starting on http://localhost:${PORT}`);
  });
}

startServer();
