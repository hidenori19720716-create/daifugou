import React, { useState } from 'react';
import { GameState, GameRules, Player } from '../types';
import { Users, Bot, Settings, Play, ShieldAlert, Wifi, WifiOff, Trash2 } from 'lucide-react';

interface LobbyProps {
  state: GameState;
  yourPlayerId: string;
  onStartGame: () => void;
  onAddAI: () => void;
  onRemoveAI: (playerId: string) => void;
  onRuleChange: (rules: Partial<GameRules>) => void;
}

export default function Lobby({
  state,
  yourPlayerId,
  onStartGame,
  onAddAI,
  onRemoveAI,
  onRuleChange,
}: LobbyProps) {
  const isHost = state.players[0]?.id === yourPlayerId;
  const currRules = state.players[0] ? (state as any).rules : null; // In real structure, we can pass rules separately or bind dynamically

  // Local state for expandable settings detail
  const [showRuleSettings, setShowRuleSettings] = useState(true);

  // Fallback if rules are not directly on state (we can bind them in host actions)
  // Let's list rule definitions so players understand them
  const ruleDefinitions = [
    {
      key: 'yagiri8' as keyof GameRules,
      title: '8切り (8-Giri)',
      description: '「8」のカードを出すと、その流れを強制的に終了させ、再度自分のターンからカードを出すことができます。',
    },
    {
      key: 'revolution4' as keyof GameRules,
      title: '革命 (Revolution)',
      description: '一度に同じ数字のペアを4枚出すと、カードの強さが「3が一番強く、2が一番弱い」に逆転します（Jokerは最強のまま）。',
    },
    {
      key: 'shibari' as keyof GameRules,
      title: 'スート縛り (Shibari)',
      description: '前の人と「全く同じマーク」のカードを出すと、そのトリック中は該当マークしか出せなくなります（ペアや階段もマーク一致で縛り発動）。',
    },
    {
      key: 'spade3Return' as keyof GameRules,
      title: 'スペ3返し (Spades 3 返し)',
      description: '場に「Joker（単体）」が出されているとき、唯一「スペードの3」だけでJokerを返して打ち破ることができます。',
    },
    {
      key: 'miyakoOchi' as keyof GameRules,
      title: '都落ち (Miyako Ochi)',
      description: '「大富豪」が次のゲームで1位を取れなかった場合、強制的にそのゲームから脱落し、強制最下位（大貧民）に転落します。',
    },
  ];

  return (
    <div id="lobby-container" className="w-full max-w-4xl mx-auto flex flex-col gap-6 md:flex-row p-4">
      {/* 1. Left side: Connected players */}
      <div id="lobby-players-card" className="flex-1 bg-white border border-zinc-200 rounded-xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-zinc-900">参加プレイヤー ({state.players.length}/4)</h2>
          </div>
          <span className="text-xs bg-zinc-100 px-2.5 py-1 rounded-full text-zinc-600 font-medium font-mono">
            CODE: {state.roomCode}
          </span>
        </div>

        <div id="lobby-players-list" className="flex flex-col gap-2.5 grow">
          {state.players.map((p, idx) => {
            const isMe = p.id === yourPlayerId;
            const isUserHost = idx === 0;

            return (
              <div
                key={p.id}
                id={`player-${p.id}`}
                className={`flex items-center justify-between p-3.5 rounded-lg border transition-all ${
                  isMe ? 'bg-indigo-50/50 border-indigo-200' : 'bg-zinc-50 border-zinc-100 hover:border-zinc-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  {p.isAI ? (
                    <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 text-lg">
                      🤖
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 font-bold">
                      {p.name.charAt(0)}
                    </div>
                  )}

                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-zinc-900 text-sm">
                        {p.name} {isMe && <span className="text-xs text-indigo-500 font-normal">(あなた)</span>}
                      </span>
                      {isUserHost && (
                        <span className="text-[10px] uppercase font-bold tracking-tight bg-red-100 text-red-700 px-1.5 py-0.5 rounded">
                          HOST
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-zinc-500 flex items-center gap-1">
                      {p.isAI ? 'オートメーションAI' : p.isOnline ? '接続中' : 'オフライン'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!p.isAI && (
                    p.isOnline ? (
                      <Wifi className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-rose-400" />
                    )
                  )}

                  {p.isAI && isHost && (
                    <button
                      id={`remove-ai-btn-${p.id}`}
                      onClick={() => onRemoveAI(p.id)}
                      className="text-zinc-400 hover:text-red-500 p-1 rounded transition hover:bg-zinc-100"
                      title="AIキック"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {state.players.length < 4 && isHost && (
            <button
              id="lobby-add-ai-btn"
              onClick={onAddAI}
              className="flex items-center justify-center gap-2 border border-dashed border-zinc-300 rounded-lg p-3 text-zinc-500 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/20 transition-all font-medium text-sm mt-2"
            >
              <Bot className="w-4 h-4" />
              + AIボットを追加
            </button>
          )}
        </div>

        {/* Start Match Controls */}
        <div id="lobby-match-controls" className="border-t pt-4 mt-auto">
          {isHost ? (
            <div className="flex flex-col gap-2">
              <button
                id="lobby-start-match-btn"
                onClick={onStartGame}
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-bold py-3 px-6 rounded-lg shadow transition duration-200"
              >
                <Play className="w-4 h-4 fill-white" />
                ゲームを開始する
              </button>
              <p className="text-center text-xs text-zinc-500 leading-tight">
                ※ 参加者が4人未満の場合、自動的に空きスロットがAIボットで埋められ、直ちに4人対戦が開始されます。
              </p>
            </div>
          ) : (
            <div className="bg-zinc-50 rounded-lg p-4 text-center border">
              <div className="inline-block animate-pulse w-2 h-2 rounded-full bg-indigo-600 mr-2" />
              <span className="text-zinc-600 font-medium text-sm">
                ホスト（{state.players[0]?.name || '接続中...'}）のゲーム開始を待っています...
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 2. Right side: Rules and game mechanics check */}
      <div id="lobby-rules-card" className="w-full md:w-80 bg-white border border-zinc-200 rounded-xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-zinc-900">ハウスルール設定</h2>
          </div>
        </div>

        <div id="lobby-rules-list" className="flex flex-col gap-4">
          {ruleDefinitions.map(rule => {
            // Check state rules dynamically
            // Since rules live inside room.rules on backend, we can access if synchronized. 
            // In case it's not, we'll keep local rule binding toggles
            const isActive = (state as any).rules ? (state as any).rules[rule.key] : true;

            return (
              <div key={rule.key} id={`rule-group-${rule.key}`} className="flex flex-col gap-1 text-left">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    id={`rule-checkbox-${rule.key}`}
                    checked={isActive}
                    disabled={!isHost}
                    onChange={(e) => {
                      onRuleChange({ [rule.key]: e.target.checked });
                    }}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-zinc-300 transition mt-1"
                  />
                  <div>
                    <span className="font-bold text-zinc-800 text-sm leading-tight block">
                      {rule.title}
                    </span>
                    <span className="text-xs text-zinc-500 leading-normal block mt-0.5">
                      {rule.description}
                    </span>
                  </div>
                </label>
              </div>
            );
          })}
        </div>
        
        {!isHost && (
          <div className="mt-2 flex items-start gap-2 p-2.5 bg-yellow-50 border border-yellow-200 rounded-lg text-xs text-yellow-800">
            <ShieldAlert className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
            <span>ルール設定を編集できるのはルームリーダー（ホスト）だけです。</span>
          </div>
        )}
      </div>
    </div>
  );
}
