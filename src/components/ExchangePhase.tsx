import React, { useState } from 'react';
import { GameState, Card } from '../types';
import PlayingCard from './PlayingCard';
import { RefreshCw, ArrowUp, ArrowDown, HelpCircle } from 'lucide-react';

interface ExchangePhaseProps {
  state: GameState;
  yourPlayerId: string;
  onSubmitExchange: (cardIds: string[]) => void;
}

export default function ExchangePhase({
  state,
  yourPlayerId,
  onSubmitExchange,
}: ExchangePhaseProps) {
  const player = state.players.find(p => p.id === yourPlayerId);
  if (!player) return null;

  const { rank } = player;
  const isDaifugo = rank === 'daifugo';
  const isFugo = rank === 'fugo';
  const isPoor = rank === 'himin' || rank === 'daihimin';
  
  // Total cards player needs to choose to return
  const expectedReturnCount = isDaifugo ? 2 : isFugo ? 1 : 0;

  // Track chosen cards to return
  const [selectedCards, setSelectedCards] = useState<Card[]>([]);

  const handleCardToggle = (card: Card) => {
    if (selectedCards.some(c => c.id === card.id)) {
      setSelectedCards(selectedCards.filter(c => c.id !== card.id));
    } else {
      if (selectedCards.length < expectedReturnCount) {
        setSelectedCards([...selectedCards, card]);
      } else if (expectedReturnCount === 1) {
        // If they select another card and limit is 1, replace previous choice.
        setSelectedCards([card]);
      }
    }
  };

  const handleSubmit = () => {
    if (selectedCards.length !== expectedReturnCount) return;
    onSubmitExchange(selectedCards.map(c => c.id));
  };

  // Check if player has already submitted their choice
  const hasSubmitted = 
    (isDaifugo && state.exchange?.daifugoSubmitted) ||
    (isFugo && state.exchange?.fugoSubmitted);

  return (
    <div id="exchange-phase-container" className="w-full max-w-4xl mx-auto p-4 flex flex-col gap-6">
      
      {/* Stage Header Info banner */}
      <div id="exchange-banner" className="bg-gradient-to-r from-amber-500/10 to-indigo-500/10 border border-indigo-100 rounded-xl p-5 shadow-sm text-center flex flex-col items-center gap-2">
        <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" style={{ animationDuration: '6s' }} />
        <h2 className="text-xl font-bold text-zinc-900">身分カード交換フェーズ</h2>
        <p className="text-sm text-zinc-600 max-w-xl">
          前回の順位に基づき、カード交換が行われます。富める者はさらに富み、貧しき者は再起を誓いましょう。
        </p>
      </div>

      {/* Poor players (Daihimin / Himin) or Heimin view */}
      {isPoor && (
        <div id="exchange-poor-view" className="bg-white border rounded-xl p-8 shadow-sm text-center flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center text-red-500 text-3xl">
            <ArrowUp className="w-8 h-8 animate-bounce" />
          </div>
          <h3 className="text-lg font-bold text-zinc-800">
            あなたの現在の階級: {rank === 'daihimin' ? '大貧民 💀' : '貧民 🏚️'}
          </h3>
          <p className="text-zinc-600 font-medium text-sm max-w-md">
            規定により、あなたの手元の最強カード {rank === 'daihimin' ? '2枚' : '1枚'} は、自動的に
            {rank === 'daihimin' ? ' 大富豪' : ' 富豪'} に贈与されました。
          </p>
          <div className="bg-zinc-50 border rounded-lg p-4 w-full max-w-md text-left text-xs text-zinc-500 mt-2">
            <strong>💡 ルールおさらい:</strong> カード交換完了後、大富豪/富豪が指定した不要カードがあなたの手札に届きます。対価カードが配られるまで、しばらくお待ちください。
          </div>
          <div className="flex items-center gap-2 text-zinc-400 font-medium text-sm mt-4">
            <div className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
            <span>大富豪・富豪がカード選定中...</span>
          </div>
        </div>
      )}

      {/* Heimin view */}
      {rank === 'heimin' && (
        <div id="exchange-heimin-view" className="bg-white border rounded-xl p-8 shadow-sm text-center flex flex-col items-center gap-4">
          <h3 className="text-lg font-bold text-zinc-800">
            あなたの現在の階級: 平民 🌾
          </h3>
          <p className="text-zinc-600 font-medium text-sm max-w-md">
            平民同士でのカード交換は発生しません。他プレイヤーのカード交換が終了するまでお待ちください。
          </p>
          <div className="flex items-center gap-2 text-zinc-400 font-medium text-sm mt-4">
            <div className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
            <span>カード交換完了を待っています...</span>
          </div>
        </div>
      )}

      {/* Rich players (Daifugo / Fugo) view */}
      {(isDaifugo || isFugo) && (
        <div id="exchange-rich-view" className="bg-white border border-zinc-200 rounded-xl p-6 shadow-sm flex flex-col gap-6">
          <div className="flex flex-col gap-1 border-b pb-4">
            <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
              <span className="text-2xl">{isDaifugo ? '👑 大富豪' : '🎩 富豪'}</span>
              カード返却フォーム
            </h3>
            <p className="text-sm text-zinc-500">
              {isDaifugo 
                ? '大貧民から最強の2枚を徴収しました。代わりにあなたの手札から「任意の2枚」を選んで返却してください。' 
                : '貧民から最強の1枚を徴収しました。代わりにあなたの手札から「任意の1枚」を選んで返却してください。'
              }
            </p>
          </div>

          {hasSubmitted ? (
            <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-6 py-8 text-center flex flex-col items-center gap-3">
              <div className="text-4xl">✅</div>
              <h4 className="text-base font-bold text-zinc-800">返却カードを提出しました！</h4>
              <p className="text-xs text-zinc-500">
                他プレイヤーの選択が終わると自動的に次のゲームが始まります。
              </p>
            </div>
          ) : (
            <>
              {/* Return count selector status */}
              <div className="flex items-center justify-between bg-zinc-50 border rounded-lg p-4">
                <div className="flex items-center gap-2 text-sm text-zinc-700">
                  <ArrowDown className="w-4 h-4 text-emerald-500" />
                  <span>返却カードの選択状態:</span>
                  <span className="font-bold text-indigo-600 font-mono">
                    {selectedCards.length} / {expectedReturnCount} 枚
                  </span>
                </div>

                <button
                  id="exchange-submit-btn"
                  onClick={handleSubmit}
                  disabled={selectedCards.length !== expectedReturnCount}
                  className={`px-5 py-2 rounded-lg font-bold text-sm transition ${
                    selectedCards.length === expectedReturnCount
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow cursor-pointer'
                      : 'bg-zinc-100 text-zinc-400 cursor-not-allowed border'
                  }`}
                >
                  カードを決定して渡す
                </button>
              </div>

              {/* Hand cards selection */}
              <div>
                <h4 className="font-bold text-zinc-800 text-sm mb-3">
                  手首のカードから {expectedReturnCount} 枚 タップして選んでください:
                </h4>
                <div id="exchange-hand-cards" className="flex flex-wrap gap-3.5 justify-center p-3 bg-zinc-50 rounded-xl border border-zinc-100 min-h-[140px]">
                  {player.cards.map((card) => {
                    const isSelected = selectedCards.some(c => c.id === card.id);
                    return (
                      <div key={card.id}>
                        <PlayingCard
                          card={card}
                          selected={isSelected}
                          onClick={() => handleCardToggle(card)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

        </div>
      )}

    </div>
  );
}
