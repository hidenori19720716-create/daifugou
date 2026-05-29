import React from 'react';
import { Card, Suit } from '../types';

interface PlayingCardProps {
  card: Card;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
}

export default function PlayingCard({
  card,
  selected = false,
  disabled = false,
  onClick,
  size = 'md',
}: PlayingCardProps) {
  const { suit, rankLabel } = card;

  // Identify suits
  const isRed = suit === 'hearts' || suit === 'diamonds';
  const isJoker = suit === 'joker';

  const suitSymbols: Record<Suit, string> = {
    spades: '♠',
    hearts: '♥',
    diamonds: '♦',
    clubs: '♣',
    joker: '🃏',
  };

  const suitColorClass = isJoker
    ? 'text-purple-600'
    : isRed
    ? 'text-red-500'
    : 'text-zinc-800';

  const sizeClasses = {
    sm: 'w-14 h-20 text-xs rounded-sm shadow-sm',
    md: 'w-20 h-28 text-sm rounded-md shadow-md sm:w-24 sm:h-34 sm:text-base',
    lg: 'w-24 h-34 rounded-md shadow-lg sm:w-28 sm:h-40 text-lg',
  };

  return (
    <div
      id={`card-${card.id}`}
      onClick={!disabled && onClick ? onClick : undefined}
      className={`
        relative flex flex-col justify-between p-2 select-none border-2 bg-white transition-all duration-200 cursor-pointer
        ${sizeClasses[size]}
        ${
          selected
            ? 'border-indigo-600 -translate-y-4 shadow-indigo-200 shadow-lg scale-105'
            : 'border-zinc-200 hover:border-zinc-400 hover:-translate-y-2'
        }
        ${disabled ? 'opacity-40 cursor-not-allowed grayscale' : 'opacity-100'}
      `}
      style={{
        transition: 'transform 0.15s ease-out, border-color 0.15s, box-shadow 0.15s, opacity 0.15s',
      }}
    >
      {/* Top Left Indicator */}
      <div className={`flex flex-col items-center leading-none ${suitColorClass}`}>
        <span className="font-bold tracking-tighter">{rankLabel}</span>
        <span className="text-xs sm:text-sm">{suitSymbols[suit]}</span>
      </div>

      {/* Center Illustration */}
      <div className="flex items-center justify-center grow">
        <span className={`text-2xl sm:text-3xl ${suitColorClass}`}>
          {suitSymbols[suit]}
        </span>
      </div>

      {/* Bottom Right Indicator (Inverted if possible, or just mirrored) */}
      <div className={`flex flex-col items-center self-end leading-none rotate-180 ${suitColorClass}`}>
        <span className="font-bold tracking-tighter">{rankLabel}</span>
        <span className="text-xs sm:text-sm">{suitSymbols[suit]}</span>
      </div>

      {/* Selected Indicator Glow Overlay */}
      {selected && (
        <div className="absolute inset-0 rounded-md border border-indigo-400 pointer-events-none animate-pulse" />
      )}
    </div>
  );
}
