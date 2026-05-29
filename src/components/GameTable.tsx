import React, { useState, useEffect } from 'react';
import { GameState, Card, Player, Play, GameRules } from '../types';
import PlayingCard from './PlayingCard';
import { isValidPlay, getSuitSymbol, getCardStrength } from '../gameEngine';
import { Shield, Sparkles, MessageSquare, ArrowRight, CornerDownRight, Volume2 } from 'lucide-react';

interface GameTableProps {
  state: GameState;
  yourPlayerId: string;
  onPlayCards: (cardIds: string[]) => void;
  onPass: () => void;
  onSendPresetChat: (text: string) => void;
}

export default function GameTable({
  state,
  yourPlayerId,
  onPlayCards,
  onPass,
  onSendPresetChat,
}: GameTableProps) {
  const { activeTrick, turnIndex, revolution, players, logs, chat } = state;

  // Active player user
  const me = players.find(p => p.id === yourPlayerId);
  const myIndex = players.findIndex(p => p.id === yourPlayerId);
  const isMyTurn = players[turnIndex]?.id === yourPlayerId;

  // Local card selection state
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [chatInput, setChatInput] = useState('');

  // Auto clean-up selection when turn shifts
  useEffect(() => {
    setSelectedCardIds([]);
  }, [turnIndex]);

  if (!me || myIndex === -1) return null;

  // Derive clockwise players:
  // Pos 0: Bottom = Me
  // Pos 1: Left = Me + 1
  // Pos 2: Top = Me + 2
  // Pos 3: Right = Me + 3
  const getClockwisePlayers = (): { position: 'bottom' | 'left' | 'top' | 'right'; player: Player; isTurn: boolean }[] => {
    const arranged: { position: 'bottom' | 'left' | 'top' | 'right'; player: Player; isTurn: boolean }[] = [];
    const positions: ('bottom' | 'left' | 'top' | 'right')[] = ['bottom', 'left', 'top', 'right'];

    for (let i = 0; i < 4; i++) {
      const idx = (myIndex + i) % players.length;
      const p = players[idx];
      if (p) {
        arranged.push({
          position: positions[i],
          player: p,
          isTurn: turnIndex === idx,
        });
      }
    }
    return arranged;
  };

  const clockwiseSeats = getClockwisePlayers();
  const leftSeat = clockwiseSeats.find(s => s.position === 'left');
  const topSeat = clockwiseSeats.find(s => s.position === 'top');
  const rightSeat = clockwiseSeats.find(s => s.position === 'right');

  // Handle hand card click selection
  const handleCardClick = (card: Card) => {
    if (selectedCardIds.includes(card.id)) {
      setSelectedCardIds(selectedCardIds.filter(id => id !== card.id));
    } else {
      setSelectedCardIds([...selectedCardIds, card.id]);
    }
  };

  // Run dynamic analysis on current card selections
  const analyzedSelection = () => {
    const selectedCards = me.cards.filter(c => selectedCardIds.includes(c.id));
    if (selectedCards.length === 0) return { valid: false, reason: 'カードを選択してください。' };

    // Fetch rule settings from state. Since rules are set on server, we pass nominal rules or state.rules if available
    const activeRules: GameRules = (state as any).rules || {
      yagiri8: true,
      revolution4: true,
      shibari: true,
      spade3Return: true,
      miyakoOchi: true,
    };

    return isValidPlay(
      selectedCards,
      activeTrick.lastPlay,
      revolution,
      activeTrick.suitRestriction,
      activeRules
    );
  };

  const currentAnalysis = analyzedSelection();

  const handlePlaySelected = () => {
    if (currentAnalysis.valid && isMyTurn) {
      onPlayCards(selectedCardIds);
      setSelectedCardIds([]);
    }
  };

  // Convert English status class to Japanese badge
  const getRankBadge = (rank: string) => {
    const mapper: Record<string, { label: string; style: string }> = {
      daifugo: { label: '👑 大富豪', style: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
      fugo: { label: '🎩 富豪', style: 'bg-blue-100 text-blue-800 border-blue-200' },
      heimin: { label: '🌾 平民', style: 'bg-zinc-100 text-zinc-700 border-zinc-200' },
      himin: { label: '🏚️ 貧民', style: 'bg-orange-100 text-orange-800 border-orange-200' },
      daihimin: { label: '💀 大貧民', style: 'bg-red-100 text-red-800 border-red-200' },
    };
    return mapper[rank] || { label: '🌾 平民', style: 'bg-zinc-100 text-zinc-700' };
  };

  const getFinishedBadge = (rank: number) => {
    const colors = ['bg-amber-500 text-white', 'bg-zinc-400 text-white', 'bg-amber-700 text-white', 'bg-rose-950 text-white'];
    return (
      <span className={`text-[10px] sm:text-xs font-black uppercase px-2 py-0.5 rounded-full shadow-sm ${colors[rank - 1] || 'bg-zinc-600 text-white'}`}>
        あがり {rank}着
      </span>
    );
  };

  // Emotion chatting presets
  const presets = ['よろしく！', 'パスします', '強い！👏', 'やったー！', '革命だ！🌀', 'ドンマイ！', 'あちゃー😱'];

  return (
    <div id="game-table-container" className="grow w-full max-w-6xl mx-auto flex flex-col lg:flex-row gap-5 p-3 md:p-4 select-none">
      
      {/* SECTION 1: THE GAME FIELD (Seats, Center Board, Actions) */}
      <div id="game-felt-card" className="flex-1 bg-emerald-950 rounded-2xl p-4 md:p-6 shadow-2xl relative border-4 border-emerald-800 flex flex-col justify-between overflow-hidden min-h-[580px]">
        {/* Abstract card table background lines for premium visual */}
        <div className="absolute inset-0 border border-emerald-500/10 rounded-xl pointer-events-none margin-4" />
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] rounded-full border border-emerald-500/5 pointer-events-none" />

        {/* --- POS 1: NORTH SEAT --- */}
        <div id="seat-top" className="flex justify-center h-20">
          {topSeat && (
            <div className={`flex flex-col items-center bg-emerald-900/90 border rounded-xl p-2.5 px-4 min-w-[150px] transition shadow relative ${
              topSeat.isTurn ? 'border-amber-400 ring-2 ring-amber-400 ring-offset-2 ring-offset-emerald-950' : 'border-emerald-800'
            }`}>
              {/* Finished Overlay / Pass indicators */}
              {topSeat.player.finishedRank ? (
                <div className="absolute inset-0 bg-emerald-950/90 rounded-xl flex items-center justify-center p-1.5 z-10">
                  {getFinishedBadge(topSeat.player.finishedRank)}
                </div>
              ) : topSeat.player.isPass ? (
                <div className="absolute inset-0 bg-zinc-950/70 rounded-xl flex items-center justify-center p-1.5 z-10">
                  <span className="text-zinc-300 font-extrabold tracking-widest text-xs uppercase bg-zinc-800 border-zinc-700 border px-3 py-1 rounded">PASS</span>
                </div>
              ) : null}

              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${topSeat.player.isOnline ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                <span className="text-emerald-100 font-bold text-xs max-w-[100px] truncate">{topSeat.player.name}</span>
                {topSeat.player.isAI && <span className="text-[9px] bg-amber-500/30 text-amber-200 border border-amber-500/20 px-1 rounded">AI</span>}
              </div>

              {/* Hand count back-indicator */}
              <div className="flex items-center gap-1.5 mt-1.5">
                <div className="w-5 h-7 rounded border border-emerald-600 bg-emerald-800 flex items-center justify-center text-[10px] text-emerald-300 font-bold font-serif shadow-sm">
                  🎴
                </div>
                <span className="text-emerald-300 text-xs font-bold font-mono">x {topSeat.player.cardCount} 枚</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${getRankBadge(topSeat.player.rank).style}`}>
                  {getRankBadge(topSeat.player.rank).label}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* MIDDLE SECTION: WEST, CENTER, EAST */}
        <div id="seat-middle-row" className="flex justify-between items-center grow my-2 relative">
          
          {/* --- POS 2: WEST SEAT (Left) --- */}
          <div id="seat-left" className="w-[150px] flex justify-start pl-1">
            {leftSeat && (
              <div className={`flex flex-col items-center bg-emerald-900/90 border rounded-xl p-2.5 px-4 w-full transition shadow relative ${
                leftSeat.isTurn ? 'border-amber-400 ring-2 ring-amber-400 ring-offset-2 ring-offset-emerald-950' : 'border-emerald-800'
              }`}>
                {leftSeat.player.finishedRank ? (
                  <div className="absolute inset-0 bg-emerald-950/90 rounded-xl flex items-center justify-center p-1.5 z-10">
                    {getFinishedBadge(leftSeat.player.finishedRank)}
                  </div>
                ) : leftSeat.player.isPass ? (
                  <div className="absolute inset-0 bg-zinc-950/70 rounded-xl flex items-center justify-center p-1.5 z-10">
                    <span className="text-zinc-300 font-extrabold tracking-widest text-xs uppercase bg-zinc-800 border-zinc-700 border px-3 py-1 rounded">PASS</span>
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${leftSeat.player.isOnline ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                  <span className="text-emerald-100 font-bold text-xs max-w-[90px] truncate">{leftSeat.player.name}</span>
                </div>
                <div className="flex items-center gap-1 mt-1">
                  {leftSeat.player.isAI && <span className="text-[9px] bg-amber-500/30 text-amber-200 border border-amber-500/20 px-1 rounded">AI</span>}
                  <span className={`text-[10px] px-1 rounded border ${getRankBadge(leftSeat.player.rank).style}`}>
                    {getRankBadge(leftSeat.player.rank).label}
                  </span>
                </div>

                <div className="flex items-center gap-1 mt-2.5">
                  <div className="w-4 h-6 rounded border border-emerald-600 bg-emerald-800 flex items-center justify-center text-[9px] text-emerald-300 font-bold shadow-sm">
                    🎴
                  </div>
                  <span className="text-emerald-300 text-xs font-bold font-mono">x {leftSeat.player.cardCount} 枚</span>
                </div>
              </div>
            )}
          </div>

          {/* --- POS 3: CENTER BOARD (Active play pile) --- */}
          <div id="board-center-pile" className="flex-1 flex flex-col items-center justify-center p-4 min-h-[160px] max-w-[280px] bg-emerald-900/40 border border-emerald-500/10 rounded-2xl relative mx-2">
            
            {/* Passive Rules HUD Indicators */}
            <div className="absolute top-2 left-2 flex flex-col gap-1 z-10">
              {revolution && (
                <span className="flex items-center gap-1 text-[10px] font-black bg-purple-100 border border-purple-300 text-purple-800 px-1.5 py-0.5 rounded shadow-sm animate-pulse whitespace-nowrap">
                  🌀 革命中
                </span>
              )}
              {activeTrick.isShibariActive && (
                <span className="flex items-center gap-1 text-[10px] font-black bg-rose-100 border border-rose-300 text-rose-800 px-1.5 py-0.5 rounded shadow-sm whitespace-nowrap">
                  🔒 縛り中
                </span>
              )}
            </div>

            {/* Render top card sequence in active trick */}
            {activeTrick.lastPlay ? (
              <div className="flex flex-col items-center transition-all animate-fade-in duration-300">
                <span className="text-[10px] font-bold text-emerald-300 mb-2 uppercase tracking-wide">
                  場に出ている役 ({activeTrick.lastPlay.type})
                </span>

                {/* Overlapped played cards */}
                <div className="flex gap-1.5 justify-center flex-wrap max-w-[220px]">
                  {activeTrick.lastPlay.cards.map((c, i) => (
                    <div key={i} className="scale-85 origin-center">
                      <PlayingCard card={c} size="sm" />
                    </div>
                  ))}
                </div>

                <p className="text-[10px] font-semibold text-emerald-300 mt-2 bg-emerald-950/70 border border-emerald-800 px-2 py-0.5 rounded">
                  出した人: {activeTrick.lastPlay.playerName}
                </p>
              </div>
            ) : (
              <div className="text-center text-emerald-500/60 p-4 border border-dashed border-emerald-800/60 rounded-xl grow flex flex-col items-center justify-center">
                <Sparkles className="w-5 h-5 mb-1.5 opacity-50" />
                <span className="text-xs font-bold font-sans">場がクリアな状態</span>
                <span className="text-[10px] mt-0.5 leading-tight text-emerald-500/40">自由にカードを出せます</span>
              </div>
            )}
          </div>

          {/* --- POS 4: EAST SEAT (Right) --- */}
          <div id="seat-right" className="w-[150px] flex justify-end pr-1">
            {rightSeat && (
              <div className={`flex flex-col items-center bg-emerald-900/90 border rounded-xl p-2.5 px-4 w-full transition shadow relative ${
                rightSeat.isTurn ? 'border-amber-400 ring-2 ring-amber-400 ring-offset-2 ring-offset-emerald-950' : 'border-emerald-800'
              }`}>
                {rightSeat.player.finishedRank ? (
                  <div className="absolute inset-0 bg-emerald-950/90 rounded-xl flex items-center justify-center p-1.5 z-10">
                    {getFinishedBadge(rightSeat.player.finishedRank)}
                  </div>
                ) : rightSeat.player.isPass ? (
                  <div className="absolute inset-0 bg-zinc-950/70 rounded-xl flex items-center justify-center p-1.5 z-10">
                    <span className="text-zinc-300 font-extrabold tracking-widest text-xs uppercase bg-zinc-800 border-zinc-700 border px-3 py-1 rounded">PASS</span>
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${rightSeat.player.isOnline ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                  <span className="text-emerald-100 font-bold text-xs max-w-[90px] truncate">{rightSeat.player.name}</span>
                </div>
                <div className="flex items-center gap-1 mt-1">
                  {rightSeat.player.isAI && <span className="text-[9px] bg-amber-500/30 text-amber-200 border border-amber-500/20 px-1 rounded">AI</span>}
                  <span className={`text-[10px] px-1 rounded border ${getRankBadge(rightSeat.player.rank).style}`}>
                    {getRankBadge(rightSeat.player.rank).label}
                  </span>
                </div>

                <div className="flex items-center gap-1 mt-2.5">
                  <div className="w-4 h-6 rounded border border-emerald-600 bg-emerald-800 flex items-center justify-center text-[9px] text-emerald-300 font-bold shadow-sm">
                    🎴
                  </div>
                  <span className="text-emerald-300 text-xs font-bold font-mono">x {rightSeat.player.cardCount} 枚</span>
                </div>
              </div>
            )}
          </div>

        </div>

        {/* --- POS 5: SOUTH SEAT (You, active dashboard) --- */}
        <div id="seat-bottom-you" className="flex flex-col gap-3 z-10">
          
          {/* Action validation banner */}
          <div id="play-help-panel" className="bg-emerald-950/90 border border-emerald-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            
            {/* Left: Validation message helper */}
            <div className="flex items-center gap-2 text-xs text-left">
              <span className="text-lg">💡</span>
              <div className="flex flex-col">
                {isMyTurn ? (
                  selectedCardIds.length > 0 ? (
                    currentAnalysis.valid ? (
                      <span className="text-emerald-300 font-bold">
                        選択中（{(currentAnalysis as any).playAnalysis?.type === 'single' ? '単一' : (currentAnalysis as any).playAnalysis?.type === 'pair' ? 'ペア' : (currentAnalysis as any).playAnalysis?.type === 'triple' ? '3枚組' : (currentAnalysis as any).playAnalysis?.type === 'quad' ? '4枚組' : '階段'}）: 場に出せます！
                      </span>
                    ) : (
                      <span className="text-amber-400 font-medium leading-none">
                        {currentAnalysis.reason}
                      </span>
                    )
                  ) : (
                    <span className="text-emerald-400 font-medium">あなたの番です。出すカードを選んでください。</span>
                  )
                ) : (
                  <span className="text-emerald-500/80">他プレイヤーの手番です。</span>
                )}
              </div>
            </div>

            {/* Right: Master control play / pass keys */}
            <div className="flex items-center gap-2">
              <button
                id="action-pass-btn"
                onClick={onPass}
                disabled={!isMyTurn || me.isPass || me.finishedRank !== null}
                className={`px-4 py-2 font-extrabold text-xs tracking-wider rounded border bg-emerald-900 border-emerald-700 hover:bg-emerald-800 hover:text-white transition uppercase text-emerald-300 ${
                  (!isMyTurn || me.isPass || me.finishedRank !== null) ? 'opacity-30 cursor-not-allowed' : ''
                }`}
              >
                パスする (Pass)
              </button>

              <button
                id="action-play-btn"
                onClick={handlePlaySelected}
                disabled={!isMyTurn || !currentAnalysis.valid}
                className={`flex items-center gap-1 px-5 py-2 font-black text-xs uppercase tracking-wider rounded shadow transition ${
                  isMyTurn && currentAnalysis.valid
                    ? 'bg-amber-400 hover:bg-amber-500 text-emerald-950 hover:scale-103 cursor-pointer'
                    : 'bg-emerald-850 text-emerald-600 border border-emerald-800 cursor-not-allowed'
                }`}
              >
                選んだカードを出す
                <CornerDownRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive hand card stack container */}
          <div className="flex flex-col items-center">
            {me.finishedRank ? (
              <div className="bg-emerald-900/50 p-6 rounded-2xl border border-emerald-800/80 text-center flex flex-col items-center justify-center min-h-[110px]">
                {getFinishedBadge(me.finishedRank)}
                <span className="text-emerald-300 text-xs font-semibold mt-2 block">あなたはあがりました！お疲れ様でした。そのまま戦況を見守りましょう。</span>
              </div>
            ) : (
              <div id="my-hand-cards" className="flex justify-center -space-x-4 sm:-space-x-6 hover:space-x-1.5 focus-within:space-x-1.5 p-3.5 bg-emerald-950/60 border border-emerald-900 rounded-2xl min-h-[148px] max-w-full overflow-x-auto transition-all scrollbar-hide">
                {me.cards.map((card) => {
                  const isSelected = selectedCardIds.includes(card.id);
                  let isCardDisabled = !isMyTurn;

                  if (isMyTurn) {
                    // Smart advice: highlight cards that are potentially valid to choose.
                    // This is simple: let player select anything, and check full combination validity.
                  }

                  return (
                    <div
                      key={card.id}
                      className="transition-all duration-150 transform hover:-translate-y-4 focus-within:-translate-y-4"
                    >
                      <PlayingCard
                        card={card}
                        selected={isSelected}
                        disabled={isCardDisabled}
                        onClick={() => handleCardClick(card)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

      </div>

      {/* SECTION 2: SIDE LOGS AND REAL-TIME SOCIAL CHAT PANEL */}
      <div id="side-logs-chat-card" className="w-full lg:w-80 flex flex-col gap-4">
        
        {/* Logs Card */}
        <div className="flex-1 bg-white border border-zinc-200 rounded-xl p-4 flex flex-col max-h-[300px]">
          <h3 className="font-bold text-zinc-900 text-sm border-b pb-1.5 mb-2">対戦ログ (Game History)</h3>
          <div id="game-logs-scroll" className="grow overflow-y-auto flex flex-col gap-1 pr-1 text-zinc-600 text-xs text-left">
            {logs.slice(-25).reverse().map((log, i) => (
              <div key={i} className="flex gap-1 items-start bg-zinc-50 border-l-2 border-zinc-300 rounded p-1 leading-tight font-sans">
                <span className="text-[10px] text-zinc-400 shrink-0 font-mono">▸</span>
                <span>{log}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Real-time Preset Chat Card */}
        <div className="flex-1 bg-white border border-zinc-200 rounded-xl p-4 flex flex-col justify-between max-h-[350px]">
          <div>
            <h3 className="font-bold text-zinc-900 text-sm border-b pb-1.5 flex items-center justify-between">
              <span>リアルタイムチャット</span>
              <MessageSquare className="w-4 h-4 text-zinc-500" />
            </h3>
            
            {/* Quick Presets for interaction in card tables */}
            <div className="flex flex-wrap gap-1 mt-2 pb-2.5 border-b">
              {presets.map((msg, i) => (
                <button
                  key={i}
                  id={`preset-chat-${i}`}
                  onClick={() => onSendPresetChat(msg)}
                  className="text-[10px] sm:text-xs font-semibold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 hover:text-indigo-700 rounded px-2 py-1 transition border border-indigo-100 uppercase"
                >
                  {msg}
                </button>
              ))}
            </div>
          </div>

          {/* Scrolling messages */}
          <div id="chat-messages-scroll" className="grow overflow-y-auto flex flex-col gap-1.5 my-2.5 pr-1 max-h-[180px] text-left">
            {chat.slice(-15).reverse().map((c) => {
              const isSys = c.playerId === 'system';
              return (
                <div key={c.id} className="text-xs leading-normal">
                  {isSys ? (
                    <div className="text-zinc-500 font-semibold italic bg-zinc-50 p-1.5 rounded leading-tight">
                      {c.text}
                    </div>
                  ) : (
                    <div>
                      <strong className="text-zinc-800 text-[11px] block leading-none">{c.playerName}</strong>
                      <span className="bg-zinc-100 text-zinc-700 px-2.5 py-1.5 rounded-lg inline-block rounded-tl-none border mt-1">
                        {c.text}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Manual chat input bar */}
          <form
            id="chat-manual-form"
            onSubmit={(e) => {
              e.preventDefault();
              const text = chatInput.trim();
              if (text) {
                onSendPresetChat(text);
                setChatInput('');
              }
            }}
            className="flex gap-1.5 border-t pt-2.5"
          >
            <input
              type="text"
              id="chat-manual-input"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="メッセージを送る..."
              className="grow text-xs border rounded-lg px-2.5 py-1.5 text-zinc-800 focus:outline-indigo-600"
              maxLength={100}
            />
            <button
              id="chat-send-submit-btn"
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg px-3 py-1.5 text-xs shadow-sm transition"
            >
              送信
            </button>
          </form>
        </div>

      </div>

    </div>
  );
}
