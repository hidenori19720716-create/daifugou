import React from 'react';
import { GameState } from '../types';
import { Trophy, RefreshCw, LogOut, Medal } from 'lucide-react';

interface SummaryProps {
  state: GameState;
  yourPlayerId: string;
  onNextMatch: () => void;
  onRestartLobby: () => void;
}

export default function Summary({
  state,
  yourPlayerId,
  onNextMatch,
  onRestartLobby,
}: SummaryProps) {
  const isHost = state.players[0]?.id === yourPlayerId;

  // Sort players by their finishedRank (1, 2, 3, 4)
  const rankedPlayers = [...state.players].sort((a, b) => {
    const valA = a.finishedRank ?? 99;
    const valB = b.finishedRank ?? 99;
    return valA - valB;
  });

  const getRankEmoji = (rank: number) => {
    const medals = ['🥇', '🥈', '🥉', '💀'];
    return medals[rank - 1] || '👤';
  };

  const getNextRankLabel = (rank: number) => {
    const labels = [
      { text: '👑 大富豪 (Grand Millionaire)', style: 'text-yellow-600 bg-yellow-50 border-yellow-250' },
      { text: '🎩 富豪 (Millionaire)', style: 'text-blue-600 bg-blue-50 border-blue-250' },
      { text: '🏚️ 貧民 (Pauper)', style: 'text-orange-600 bg-orange-50 border-orange-250' },
      { text: '💀 大貧民 (Grand Pauper)', style: 'text-red-600 bg-red-50 border-red-250' },
    ];
    return labels[rank - 1] || { text: '🌾 平民 (Heimin)', style: 'text-zinc-600 bg-zinc-50 border-zinc-200' };
  };

  return (
    <div id="summary-container" className="w-full max-w-3xl mx-auto p-4 flex flex-col gap-6">
      
      {/* Trophy Section */}
      <div id="summary-header" className="bg-gradient-to-r from-yellow-500/10 via-amber-500/10 to-yellow-500/10 border border-amber-200 rounded-2xl p-6 text-center flex flex-col items-center gap-2 shadow-sm animate-fade-in">
        <Trophy className="w-12 h-12 text-yellow-500 animate-pulse" />
        <h2 className="text-2xl font-black text-zinc-950 tracking-tight">ゲーム（ラウンド）終了！</h2>
        <p className="text-xs sm:text-sm text-zinc-500 font-medium">
          戦いが決着しました！上位は特権を獲得し、下位は次回ゲームでの死守、そして返り咲きを狙いましょう。
        </p>
      </div>

      {/* Ranks Leaderboard */}
      <div id="summary-rankings" className="flex flex-col gap-3">
        <h3 className="font-bold text-zinc-800 text-sm pl-1 self-start">最終最終結果リーダーボード</h3>
        <div className="flex flex-col gap-2.5">
          {rankedPlayers.map((p, idx) => {
            const finalPos = p.finishedRank || (idx + 1);
            const rankConfig = getNextRankLabel(finalPos);
            const isMe = p.id === yourPlayerId;

            return (
              <div
                key={p.id}
                id={`summary-player-${p.id}`}
                className={`flex items-center justify-between p-4 rounded-xl border-2 transition ${
                  isMe ? 'bg-indigo-50/40 border-indigo-300 shadow-sm' : 'bg-white border-zinc-150 hover:border-zinc-200'
                }`}
              >
                <div className="flex items-center gap-4 text-left">
                  {/* Medal Place */}
                  <div className="w-10 h-10 rounded-full bg-zinc-50 border flex items-center justify-center text-xl shrink-0 shadow-inner">
                    {getRankEmoji(finalPos)}
                  </div>

                  <div>
                    <h4 className="font-extrabold text-zinc-900 text-sm flex items-center gap-1.5 leading-none">
                      {p.name} {isMe && <span className="text-[10px] text-indigo-500 font-normal">(あなた)</span>}
                      {p.isAI && <span className="text-[9px] bg-amber-500/10 text-amber-600 border border-amber-500/20 px-1 rounded font-normal shrink-0">AI</span>}
                    </h4>
                    
                    {/* Status mapping label */}
                    <span className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border mt-1.5 ${rankConfig.style}`}>
                      次回階級: {rankConfig.text}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs text-zinc-400 block font-semibold uppercase tracking-wider">順位</span>
                  <span className="text-lg font-black text-zinc-800 font-mono">{finalPos}等</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Call to arms buttons */}
      <div id="summary-actions" className="flex flex-col sm:flex-row gap-3 pt-2">
        {isHost ? (
          <>
            <button
              id="sum-restart-lobby-btn"
              onClick={onRestartLobby}
              className="flex-1 flex items-center justify-center gap-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold py-3.5 px-6 rounded-lg border border-zinc-200 transition"
            >
              <LogOut className="w-4 h-4" />
              ロビー（設定）に戻る
            </button>

            <button
              id="sum-next-match-btn"
              onClick={onNextMatch}
              className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-extrabold py-3.5 px-6 rounded-lg shadow-md transition"
            >
              <RefreshCw className="w-4 h-4 animate-spin-slow text-white" />
              次回のマッチを開始する（貿易へ）
            </button>
          </>
        ) : (
          <div className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-4 py-5 text-center flex flex-col items-center justify-center gap-2 shadow-sm animate-pulse">
            <RefreshCw className="w-5 h-5 text-indigo-600 animate-spin" />
            <span className="text-zinc-600 font-bold text-sm">
              ホストが次のゲーム（ラウンド）を開始するのを待っています...
            </span>
          </div>
        )}
      </div>

    </div>
  );
}
