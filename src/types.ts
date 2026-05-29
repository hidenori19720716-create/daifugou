export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs' | 'joker';

export interface Card {
  id: string; // unique card identifier (e.g., "spades_11")
  suit: Suit;
  value: number; // 3 to 15 (3..10, J=11, Q=12, K=13, A=14, 2=15). Joker = 16.
  rankLabel: string; // '3', '4', ... '10', 'J', 'Q', 'K', 'A', '2', 'JK'
}

export type PlayerRank = 'daifugo' | 'fugo' | 'heimin' | 'himin' | 'daihimin';

export interface Player {
  id: string;
  name: string;
  isAI: boolean;
  isOnline: boolean;
  isReady: boolean;
  isPass: boolean;
  rank: PlayerRank;
  finishedRank: number | null; // 1 = 1st place, 2 = 2nd, etc.
  cards: Card[]; // Hidden from other players, fully stored on server
  cardCount: number; // Publicly shared card count
}

export type PlayType = 'single' | 'pair' | 'triple' | 'quad' | 'sequence';

export interface Play {
  playerId: string;
  playerName: string;
  cards: Card[];
  type: PlayType;
  value: number; // The rank value that determines strength of this play
  isJokerWild: boolean; // True if Joker was used as a wildcard in a pair/triple/quad/sequence
}

export type GameStatus = 'lobby' | 'exchanging' | 'playing' | 'ended';

export interface ExchangeStatus {
  // Map of playerId to cards chosen to give back
  daifugoSubmitted: boolean;
  daifugoCards: Card[];
  fugoSubmitted: boolean;
  fugoCards: Card[];
  // Automated transfers from poor to rich
  poorToRichTransferred: boolean;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  timestamp: number;
}

export interface GameState {
  roomCode: string;
  status: GameStatus;
  players: Player[];
  activeTrick: {
    plays: Play[]; // History of plays in the current trick
    lastPlay: Play | null; // The current active play to beat
    suitRestriction: Suit[] | null; // If shibari is active, only these suits can be played
    isShibariActive: boolean; // Is suit-restriction/shibari active?
  };
  turnIndex: number;
  revolution: boolean; // True if card strengths are inverted
  matchCount: number;
  winnerOrder: string[]; // List of playerIds in order of finishing
  exchange: ExchangeStatus | null;
  logs: string[]; // Event logs for players to read what happened
  chat: ChatMessage[];
}

// Client to Server WebSocket messages
export type ClientMessage =
  | { type: 'join'; roomCode: string; playerName: string; playerId?: string }
  | { type: 'start_game' }
  | { type: 'play_cards'; cardIds: string[]; wildSuit?: Suit } // wildSuit is needed if playing a Joker as wildcard in a single or sequence
  | { type: 'pass' }
  | { type: 'submit_exchange'; cardIds: string[] }
  | { type: 'send_chat'; text: string }
  | { type: 'restart_lobby' }
  | { type: 'add_ai' }
  | { type: 'remove_ai'; playerId: string }
  | { type: 'change_rules'; rules: Partial<GameRules> };

export interface GameRules {
  yagiri8: boolean; // 8-giri (8 ends the turn immediately)
  revolution4: boolean; // Playing 4 of same rank triggers Revolution
  shibari: boolean; // Suit lock when matching suit is played
  spade3Return: boolean; // Spades 3 beats Joker single
  miyakoOchi: boolean; // Capital Exile: Daifugo demoted to Daihimin if they don't finish 1st
}

// Server to Client WebSocket messages
export type ServerMessage =
  | { type: 'room_state'; state: GameState; yourPlayerId: string }
  | { type: 'error'; message: string };
