import { Card, Suit, Play, PlayType, Player, GameState, GameRules } from './types';

// Let's create a standard 53-card deck (1 Jolly/Joker)
export function createDeck(): Card[] {
  const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const deck: Card[] = [];

  // Values: 3 to 15
  // 3-10: normal
  // J: 11, Q: 12, K: 13, A: 14, 2: 15
  for (const suit of suits) {
    for (let val = 3; val <= 15; val++) {
      let label = val.toString();
      if (val === 11) label = 'J';
      else if (val === 12) label = 'Q';
      else if (val === 13) label = 'K';
      else if (val === 14) label = 'A';
      else if (val === 15) label = '2';

      deck.push({
        id: `${suit}_${val}`,
        suit,
        value: val,
        rankLabel: label,
      });
    }
  }

  // 1 Joker
  deck.push({
    id: 'joker_16',
    suit: 'joker',
    value: 16,
    rankLabel: 'JK',
  });

  return deck;
}

// Shuffle using Fisher-Yates
export function shuffle<T>(array: T[]): T[] {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Sort cards nicely in hand
// Normal: 3 is lowest, 2 is highest, Joker is last
// Suits can be sorted as Spades, Hearts, Diamonds, Clubs
export function sortCards(cards: Card[], isRevolution: boolean = false): Card[] {
  return [...cards].sort((a, b) => {
    // Joker is always strongest / last in sort
    if (a.suit === 'joker' && b.suit !== 'joker') return 1;
    if (b.suit === 'joker' && a.suit !== 'joker') return -1;
    if (a.suit === 'joker' && b.suit === 'joker') return 0;

    // In a revolution, we can either sort normally or keep strength ordering.
    // For general hand sorting, users prefer traditional low-to-high (3 to 2) 
    // but in a separate visual, or we can just sort by card value (normal low to high)
    // with a helper. Let's do normal value sorting 3 -> 2
    if (a.value !== b.value) {
      return a.value - b.value;
    }

    const suitOrder: Record<Suit, number> = {
      spades: 0,
      hearts: 1,
      diamonds: 2,
      clubs: 3,
      joker: 4,
    };
    return suitOrder[a.suit] - suitOrder[b.suit];
  });
}

// Get the actual strength in the current revolution state
export function getCardStrength(card: Card, isRevolution: boolean): number {
  if (card.suit === 'joker') return 100; // Joker is always strongest
  if (isRevolution) {
    // Standard scale is 3 (weakest) to 15 (2, strongest)
    // Reverse: 3 (strongest: 18-3 = 15) to 15 (weakest: 18-15 = 3)
    return 18 - card.value;
  } else {
    return card.value;
  }
}

// Analyze a chosen card set to see if it makes a valid play pattern
export function analyzePlay(cards: Card[]): { type: PlayType; value: number; isJokerWild: boolean } | null {
  if (cards.length === 0) return null;

  const normalCards = cards.filter(c => c.suit !== 'joker');
  const jokerCount = cards.length - normalCards.length;
  const isJokerWild = jokerCount > 0 && normalCards.length > 0;

  // 1 Card
  if (cards.length === 1) {
    return {
      type: 'single',
      value: cards[0].value,
      isJokerWild: false,
    };
  }

  // Check Sets (Pairs, Triples, Quads)
  // These require cards to be of the same rank (or wild matching)
  if (cards.length >= 2 && cards.length <= 4) {
    // Get unique normal values
    const uniqueVals = Array.from(new Set(normalCards.map(c => c.value)));
    if (uniqueVals.length === 1 || (uniqueVals.length === 0 && jokerCount > 0)) {
      // It's a set!
      const finalVal = uniqueVals.length === 1 ? uniqueVals[0] : 15; // Joker set, default strongest pair/triple/quad is value 2 (15) if purely jokers (not standard but safe)
      const playTypeMap: Record<number, PlayType> = {
        2: 'pair',
        3: 'triple',
        4: 'quad',
      };
      
      return {
        type: playTypeMap[cards.length],
        value: finalVal,
        isJokerWild,
      };
    }
  }

  // Check Kaidan / Sequences (3 or more cards in consecutive sequence of the SAME suit)
  if (cards.length >= 3) {
    // To be a sequence, we need a single suit, or wild Jokers
    // Check all non-joker suits. They must be matching!
    const uniqueSuits = Array.from(new Set(normalCards.map(c => c.suit)));
    if (uniqueSuits.length <= 1) {
      const suit = uniqueSuits.length === 1 ? uniqueSuits[0] : 'spades'; // Default if all Jokers

      // Check if values can form consecutive integers
      // Let's sort normal values
      const vals = normalCards.map(c => c.value).sort((a, b) => a - b);
      
      // Let's verify consecutive sequence allowing Joker gaps
      if (vals.length > 0) {
        // Find if we can cover the gaps using jokers
        let jokersLeft = jokerCount;
        let possible = true;
        let startVal = vals[0];
        let endVal = vals[vals.length - 1];

        // Ensure there are no duplicate values (cannot have Spades 5 and Spades 5 in standard deck)
        const hasDuplicates = new Set(vals).size !== vals.length;
        if (!hasDuplicates) {
          // Number of spaces needed: (endVal - startVal + 1) - items count
          const totalSlotsNeeded = endVal - startVal + 1;
          const gaps = totalSlotsNeeded - vals.length;
          
          if (gaps <= jokersLeft) {
            // Yes, we can fill the gaps with Jokers!
            // The representative value is standardly the highest card in the sequence (usually normal order is low to high, so highest card is endVal)
            // If we have extra Jokers, they can be appended to make it even higher.
            const finalEndVal = Math.min(15, endVal + (jokersLeft - gaps)); // up to card '2' (value 15)
            return {
              type: 'sequence',
              value: finalEndVal,
              isJokerWild,
            };
          }
        }
      }
    }
  }

  return null;
}

// Validate play candidacy against the last active play on the board
export function isValidPlay(
  cards: Card[],
  lastPlay: Play | null,
  isRevolution: boolean,
  suitRestriction: Suit[] | null,
  rules: GameRules
): { valid: boolean; reason?: string; playAnalysis?: { type: PlayType; value: number; isJokerWild: boolean } } {
  // Empty cards are not valid
  if (cards.length === 0) {
    return { valid: false, reason: 'カードが選択されていません。' };
  }

  const analysis = analyzePlay(cards);
  if (!analysis) {
    return { valid: false, reason: '無効なカードの組み合わせです。単一、同じ数字のペア・３枚・４枚、または同じマークの階段（３枚以上）をプレイしてください。' };
  }

  // Special Check: spade3Return
  if (rules.spade3Return && lastPlay && lastPlay.cards.length === 1 && lastPlay.cards[0].suit === 'joker') {
    // If last card was a single Joker, Spades 3 is a valid move (beats it!)
    if (cards.length === 1 && cards[0].suit === 'spades' && cards[0].value === 3) {
      return { valid: true, playAnalysis: analysis };
    }
  }

  // If there's no play on board, any combination is valid
  if (!lastPlay) {
    // If suitRestriction is active (from previous plays in multi-stage trick, usually clears when board clears though)
    return { valid: true, playAnalysis: analysis };
  }

  // Combination types must match (e.g. Single vs Single, Pair vs Pair, etc)
  if (analysis.type !== lastPlay.type) {
    return { valid: false, reason: `場に出ているカードの組み合わせ（${lastPlay.type === 'single' ? '単一' : lastPlay.type === 'pair' ? 'ペア' : lastPlay.type === 'triple' ? '3枚組' : lastPlay.type === 'quad' ? '4枚組' : '階段'}）と一致しません。` };
  }

  // Card count must match
  if (cards.length !== lastPlay.cards.length) {
    return { valid: false, reason: `カードの枚数が場に出ている枚数（${lastPlay.cards.length}枚）と一致しません。` };
  }

  // Value comparison
  // If playing Joker as a single, it's always valid (beats everything except Spades 3 return if rule is active)
  const isSelectedJokerSingle = cards.length === 1 && cards[0].suit === 'joker';
  
  if (!isSelectedJokerSingle) {
    // Compare strength of Representative value
    // Let's create dummy cards to evaluate proper strength
    const lastDummy: Card = lastPlay.cards[0].suit === 'joker' ? lastPlay.cards[0] : { id: 'l', suit: 'spades', value: lastPlay.value, rankLabel: '' };
    const currDummy: Card = { id: 'c', suit: 'spades', value: analysis.value, rankLabel: '' };
    
    const lastStrength = getCardStrength(lastDummy, isRevolution);
    const currStrength = getCardStrength(currDummy, isRevolution);

    if (currStrength <= lastStrength) {
      return { valid: false, reason: `カードの強さが足りません。場より強いカードを出す必要があります。` };
    }
  }

  // Suit restrictions (Shibari / Suit Lock)
  if (suitRestriction && suitRestriction.length > 0) {
    // Get non-joker suits in player play
    const nonJokerSelectedSuits = cards.filter(c => c.suit !== 'joker').map(c => c.suit);
    // Ensure all required restricted suits are present in the non-joker selection (or bridged by wildcard Jokers)
    // Let's simplify: the non-joker selected suits must be subset of restricted suits, and count + jokers covers it
    const missingSuits = suitRestriction.filter(s => !nonJokerSelectedSuits.includes(s));
    
    // Count Jokers in chosen cards
    const jokersCount = cards.filter(c => c.suit === 'joker').length;
    
    if (missingSuits.length > jokersCount) {
      return { valid: false, reason: `スート（マーク）が縛られています：${suitRestriction.map(s => getSuitSymbol(s)).join(', ')} でなければなりません。` };
    }
  }

  return { valid: true, playAnalysis: analysis };
}

// Convert suit name to symbol
export function getSuitSymbol(suit: Suit): string {
  const symbols: Record<Suit, string> = {
    spades: '♠ Spades',
    hearts: '♥ Hearts',
    diamonds: '♦ Diamonds',
    clubs: '♣ Clubs',
    joker: '🃏 Joker',
  };
  return symbols[suit];
}

// Check if playing this card triggers Shibari (Suit Lock) against the last play on board
export function checkShibari(newCards: Card[], lastPlayCards: Card[]): Suit[] | null {
  const newSuits = newCards.filter(c => c.suit !== 'joker').map(c => c.suit).sort();
  const lastSuits = lastPlayCards.filter(c => c.suit !== 'joker').map(c => c.suit).sort();

  if (newSuits.length === 0 || lastSuits.length === 0) return null;

  // Let's match if they are exact duplicates
  const isMatch = newSuits.length === lastSuits.length && newSuits.every((val, index) => val === lastSuits[index]);
  if (isMatch) {
    return newSuits;
  }
  return null;
}

// Simple bot logic to choose play or pass
export function getBotAction(
  botHand: Card[],
  lastPlay: Play | null,
  isRevolution: boolean,
  suitRestriction: Suit[] | null,
  rules: GameRules
): Card[] | null {
  // Sort bot hand by optimal value (usually lowest strength first to save energy!)
  const sortedHand = [...botHand].sort((a, b) => {
    return getCardStrength(a, isRevolution) - getCardStrength(b, isRevolution);
  });

  // If no last play, lead!
  if (!lastPlay) {
    // Try to play lowest single card (try not to play Joker if we have normal cards!)
    const normalSingles = sortedHand.filter(c => c.suit !== 'joker');
    if (normalSingles.length > 0) {
      // Find pairs first! Bots love pairs.
      // Look for a pair in normal cards
      const counts: Record<number, Card[]> = {};
      for (const card of normalSingles) {
        if (!counts[card.value]) counts[card.value] = [];
        counts[card.value].push(card);
      }
      
      const pairs = Object.values(counts).filter(arr => arr.length >= 2);
      if (pairs.length > 0) {
        // Play lowest pair
        const lowestPair = pairs.sort((a, b) => getCardStrength(a[0], isRevolution) - getCardStrength(b[0], isRevolution))[0];
        return lowestPair.slice(0, 2);
      }

      // If no pairs, play lowest single
      return [normalSingles[0]];
    } else if (sortedHand.length > 0) {
      // Play Joker as single
      return [sortedHand[0]];
    }
    return null;
  }

  // Find all possible combinations of same length in hand
  const cardsNeeded = lastPlay.cards.length;
  
  if (lastPlay.type === 'single') {
    // Check all singles in hand that are stronger
    for (const card of sortedHand) {
      const validate = isValidPlay([card], lastPlay, isRevolution, suitRestriction, rules);
      if (validate.valid) {
        return [card];
      }
    }
  } else if (lastPlay.type === 'pair' || lastPlay.type === 'triple' || lastPlay.type === 'quad') {
    // Group bot's normal cards by value
    const normalCards = sortedHand.filter(c => c.suit !== 'joker');
    const jokers = sortedHand.filter(c => c.suit === 'joker');
    
    // Find groups of matching values
    const groups: Record<number, Card[]> = {};
    for (const card of normalCards) {
      if (!groups[card.value]) groups[card.value] = [];
      groups[card.value].push(card);
    }

    // Sort group values to try lowest first
    const sortedVals = Object.keys(groups).map(Number).sort((a, b) => {
      const dummyA = { id: 'a', suit: 'spades' as Suit, value: a, rankLabel: '' };
      const dummyB = { id: 'b', suit: 'spades' as Suit, value: b, rankLabel: '' };
      return getCardStrength(dummyA, isRevolution) - getCardStrength(dummyB, isRevolution);
    });

    for (const val of sortedVals) {
      const cluster = groups[val];
      // Try playing purely from this cluster, or combine with a Joker
      if (cluster.length >= cardsNeeded) {
        // Choose of this cluster
        const candidate = cluster.slice(0, cardsNeeded);
        const validate = isValidPlay(candidate, lastPlay, isRevolution, suitRestriction, rules);
        if (validate.valid) {
          return candidate;
        }
      } else if (cluster.length + jokers.length >= cardsNeeded) {
        // Fill gap with Jokers
        const candidate = [...cluster, ...jokers.slice(0, cardsNeeded - cluster.length)];
        const validate = isValidPlay(candidate, lastPlay, isRevolution, suitRestriction, rules);
        if (validate.valid) {
          return candidate;
        }
      }
    }
  }

  // AI decides to pass
  return null;
}
