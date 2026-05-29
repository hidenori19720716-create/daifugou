import React, { useState, useEffect, useRef } from 'react';
import { GameState, ClientMessage, ServerMessage, GameRules, Suit } from './types';
import Lobby from './components/Lobby';
import ExchangePhase from './components/ExchangePhase';
import GameTable from './components/GameTable';
import Summary from './components/Summary';
import { Globe, RefreshCw, Send, AlertCircle, Sparkles, LogOut, ArrowRight, User } from 'lucide-react';

export default function App() {
  // Persistence caches
  const [cachedPlayerId] = useState<string>(() => {
    let id = localStorage.getItem('daifugo_player_id');
    if (!id) {
      id = `usr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      localStorage.setItem('daifugo_player_id', id);
    }
    return id;
  });

  const [playerName, setPlayerName] = useState(() => {
    return localStorage.getItem('daifugo_player_name') || '';
  });

  // Client states
  const [roomCode, setRoomCode] = useState('');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  
  // Websocket ref
  const socketRef = useRef<WebSocket | null>(null);

  // Auto connect or handle websocket state updates
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, []);

  const connectToRoom = (targetRoomCode: string) => {
    if (!playerName.trim()) {
      setConnectionError('名前を入力してください。');
      return;
    }

    localStorage.setItem('daifugo_player_name', playerName.trim());
    setIsConnecting(true);
    setConnectionError(null);

    // Close existing socket if opened
    if (socketRef.current) {
      socketRef.current.close();
    }

    // Connect to same host & port 3000
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}`;
    
    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      // Send join message
      const joinMsg: ClientMessage = {
        type: 'join',
        playerName: playerName.trim(),
        roomCode: targetRoomCode,
        playerId: cachedPlayerId,
      };
      ws.send(JSON.stringify(joinMsg));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as ServerMessage;
        if (msg.type === 'room_state') {
          setGameState(msg.state);
          setRoomCode(msg.state.roomCode);
          setIsConnecting(false);
        } else if (msg.type === 'error') {
          setConnectionError(msg.message);
          setIsConnecting(false);
        }
      } catch (err) {
        console.error('Error parsing server response:', err);
      }
    };

    ws.onclose = () => {
      setIsConnecting(false);
      // If we were inside a lobby/game, trigger clear and warn user about server downtime
      // To allow re-connections easily, let's keep state unless fully dismissed
    };

    ws.onerror = () => {
      setConnectionError('サーバーへの接続に失敗しました。時間をおいて再試行してください。');
      setIsConnecting(false);
    };
  };

  // Callback triggers to pass down to subcomponents
  const handleStartGame = () => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'start_game' }));
    }
  };

  const handlePlayCards = (cardIds: string[]) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'play_cards', cardIds }));
    }
  };

  const handlePass = () => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'pass' }));
    }
  };

  const handleSubmitExchange = (cardIds: string[]) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'submit_exchange', cardIds }));
    }
  };

  const handleSendChatMessage = (text: string) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'send_chat', text }));
    }
  };

  const handleRestartLobby = () => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'restart_lobby' }));
    }
  };

  const handleAddAI = () => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'add_ai' }));
    }
  };

  const handleRemoveAI = (playerId: string) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'remove_ai', playerId }));
    }
  };

  const handleRuleChange = (rules: Partial<GameRules>) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'change_rules', rules }));
    }
  };

  const handleLeaveRoom = () => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    setGameState(null);
    setRoomCode('');
    setConnectionError(null);
  };

  // Entrance Lobby Board (Login Screen)
  if (!gameState) {
    return (
      <div id="entrance-backdrop" className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
        {/* Abstract graphic highlights */}
        <div className="absolute top-1/4 left-1/4 w-80 h-80 rounded-full bg-indigo-500/5 blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full bg-amber-500/5 blur-3xl pointer-events-none" />

        <div id="entrance-card" className="w-full max-w-md bg-white border border-zinc-200 shadow-xl rounded-2xl p-6.5 relative overflow-hidden">
          
          <div className="flex flex-col items-center text-center gap-2 mb-6">
            <div className="w-14 h-14 bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white rounded-2xl shadow-md rotate-6 flex items-center justify-center text-2xl font-serif font-black select-none">
              大
            </div>
            <h1 className="text-2xl font-black text-zinc-950 tracking-tight mt-2 font-sans">
              大富豪 Online
            </h1>
            <p className="text-xs text-zinc-400 font-medium">
              オンラインで友達やAIとリアルタイム対戦できる大富豪
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {/* Player Name Form */}
            <div className="flex flex-col gap-1 text-left">
              <label htmlFor="user-name-input" className="text-xs font-bold text-zinc-600">あなたのプレイヤー名</label>
              <div className="relative mt-1">
                <input
                  type="text"
                  id="user-name-input"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value.slice(0, 12))}
                  placeholder="例: イチロー, ハナコ"
                  className="w-full text-sm border border-zinc-200 rounded-lg pl-9 pr-4 py-2.5 text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-indigo-600 transition"
                  maxLength={12}
                />
                <User className="absolute left-3 top-3 w-4 h-4 text-zinc-400" />
              </div>
            </div>

            {/* Error Indicators */}
            {connectionError && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-xs flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{connectionError}</span>
              </div>
            )}

            {/* Room Creation and Joins layout */}
            <div className="flex flex-col gap-3.5 mt-2 border-t pt-4">
              
              {/* Join custom RoomCode inputs */}
              <div className="flex flex-col gap-1 text-left">
                <label htmlFor="room-code-input" className="text-xs font-bold text-zinc-600">ルームに入室する</label>
                <div className="flex gap-2 mt-1">
                  <input
                    type="text"
                    id="room-code-input"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="部屋コードを入力"
                    className="flex-1 text-sm border border-zinc-200 rounded-lg px-3 py-2.5 text-zinc-800 focus:outline-none focus:border-indigo-600 uppercase font-mono tracking-wider font-bold"
                  />
                  <button
                    id="join-room-btn"
                    onClick={() => connectToRoom(roomCode)}
                    disabled={isConnecting}
                    className="bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold px-4 rounded-lg text-sm shadow transition duration-200 flex items-center justify-center gap-1 shrink-0"
                  >
                    {isConnecting ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <>
                        入室する
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="relative my-2 text-center">
                <hr className="border-zinc-200" />
                <span className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 px-2.5 bg-white text-[10px] text-zinc-400 font-extrabold uppercase tracking-widest">
                  または (OR)
                </span>
              </div>

              {/* Create new fresh room instantly */}
              <button
                id="create-room-btn"
                onClick={() => connectToRoom('')}
                disabled={isConnecting}
                className="w-full flex items-center justify-center gap-1.5 bg-white border border-indigo-200 hover:border-indigo-400 text-indigo-600 font-extrabold py-3.5 px-4 rounded-lg shadow-sm text-sm transition hover:bg-indigo-50/20 active:bg-indigo-50/30"
              >
                {isConnecting ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    新しく大富豪の部屋を作る
                  </>
                )}
              </button>

            </div>

          </div>

          <div className="mt-6 text-[10px] text-zinc-400 text-center leading-normal">
            このアプリケーションは大富豪（大貧民）の古典的なローカルルールに対応しています。友達と同じ部屋コードを指定して対戦することができます。
          </div>
        </div>
      </div>
    );
  }

  // Active game play structure view switcher
  return (
    <div id="game-app-wrapper" className="min-h-screen bg-zinc-950 flex flex-col font-sans transition-all">
      
      {/* 1. Header hud bar */}
      <header id="game-header-bar" className="w-full bg-zinc-900 border-b border-zinc-800/80 px-4 py-3 flex items-center justify-between text-white shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center font-black text-xs font-serif shadow">
            大
          </div>
          <div className="flex flex-col text-left leading-none">
            <span className="font-bold text-xs tracking-wide">大富豪 ONLINE</span>
            <span className="text-[10px] text-zinc-400 mt-1 font-mono tracking-tight">部屋コード: {gameState.roomCode}</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse shadow-sm" />
            <span className="text-zinc-300 text-xs font-semibold">オンライン対戦中 (LIVE)</span>
          </div>

          <button
            id="leave-room-hud-btn"
            onClick={handleLeaveRoom}
            className="flex items-center gap-1 bg-zinc-800 hover:bg-zinc-700 hover:text-white text-zinc-200 border border-zinc-700/60 rounded-lg py-1.5 px-3 text-xs transition duration-150"
          >
            <LogOut className="w-3.5 h-3.5" />
            退出
          </button>
        </div>
      </header>

      {/* 2. Main play arena view box */}
      <main id="game-playground" className="grow flex flex-col justify-center py-4 overflow-y-auto">
        {gameState.status === 'lobby' && (
          <Lobby
            state={gameState}
            yourPlayerId={cachedPlayerId}
            onStartGame={handleStartGame}
            onAddAI={handleAddAI}
            onRemoveAI={handleRemoveAI}
            onRuleChange={handleRuleChange}
          />
        )}

        {gameState.status === 'exchanging' && (
          <ExchangePhase
            state={gameState}
            yourPlayerId={cachedPlayerId}
            onSubmitExchange={handleSubmitExchange}
          />
        )}

        {gameState.status === 'playing' && (
          <GameTable
            state={gameState}
            yourPlayerId={cachedPlayerId}
            onPlayCards={handlePlayCards}
            onPass={handlePass}
            onSendPresetChat={handleSendChatMessage}
          />
        )}

        {gameState.status === 'ended' && (
          <Summary
            state={gameState}
            yourPlayerId={cachedPlayerId}
            onNextMatch={handleStartGame} // NextMatch restarts with exchange
            onRestartLobby={handleRestartLobby}
          />
        )}
      </main>

    </div>
  );
}
