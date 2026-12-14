export const HANGMAN_CATEGORIES = [
  { id: 'sweet_things', title: 'Sweet Things', icon: 'heart', desc: 'Tender moments and affectionate nicknames' },
  { id: 'date_night', title: 'Date Night', icon: 'sparkles', desc: 'Dreamy evenings and cozy couple dates' },
  { id: 'love_languages', title: 'Love Languages', icon: 'twoHearts', desc: 'How we express and cherish our connection' },
  { id: 'little_adventures', title: 'Little Adventures', icon: 'plane', desc: 'Road trips, weekend escapes, and shared memories' },
  { id: 'cute_compliments', title: 'Cute Compliments', icon: 'star', desc: 'Sweet words that make your heart flutter' },
  { id: 'movie_music', title: 'Movie & Music Nights', icon: 'theatre', desc: 'Songs and cinema we enjoy together' }
];

export const HANGMAN_PHRASES = [

  { id: 'st_01', categoryId: 'sweet_things', text: 'YOU ARE MY SUNSHINE', difficulty: 'easy', clue: 'Something warm that brightens every morning' },
  { id: 'st_02', categoryId: 'sweet_things', text: 'MORNING COFFEE AND CUDDLES', difficulty: 'medium', clue: 'Our favorite cozy weekend ritual' },
  { id: 'st_03', categoryId: 'sweet_things', text: 'SWEETER THAN RASMALAI', difficulty: 'easy', clue: 'The tastiest comparison for your smile' },
  { id: 'st_04', categoryId: 'sweet_things', text: 'LITTLE NOTES OF LOVE', difficulty: 'medium', clue: 'Hidden surprises tucked into bags or pockets' },
  { id: 'st_05', categoryId: 'sweet_things', text: 'WARM EMBRACE IN THE RAIN', difficulty: 'medium', clue: 'When the clouds pour and we stay close' },
  { id: 'st_06', categoryId: 'sweet_things', text: 'SLEEPY WHISPERS AT MIDNIGHT', difficulty: 'tricky', clue: 'Quiet late-night secrets in the dark' },

  { id: 'dn_01', categoryId: 'date_night', text: 'CANDLELIT DINNER FOR TWO', difficulty: 'easy', clue: 'A classic romantic dinner setting' },
  { id: 'dn_02', categoryId: 'date_night', text: 'STARGAZING ON THE ROOF', difficulty: 'medium', clue: 'Looking up at constellations wrapped in a blanket' },
  { id: 'dn_03', categoryId: 'date_night', text: 'SLOW DANCING IN SOCKS', difficulty: 'medium', clue: 'No fancy shoes needed in our living room' },
  { id: 'dn_04', categoryId: 'date_night', text: 'MIDNIGHT ICE CREAM RUN', difficulty: 'easy', clue: 'A spontaneous craving in the dead of night' },
  { id: 'dn_05', categoryId: 'date_night', text: 'HOLDING HANDS BY THE SEASIDE', difficulty: 'tricky', clue: 'Waves lapping our feet as the sun sets' },
  { id: 'dn_06', categoryId: 'date_night', text: 'SUNSET PICNIC IN THE PARK', difficulty: 'medium', clue: 'A checkered mat, strawberries, and warm breeze' },

  { id: 'll_01', categoryId: 'love_languages', text: 'WORDS OF AFFIRMATION', difficulty: 'medium', clue: 'Speaking love through heartfelt phrases' },
  { id: 'll_02', categoryId: 'love_languages', text: 'QUALITY TIME TOGETHER', difficulty: 'easy', clue: 'Being fully present with each other' },
  { id: 'll_03', categoryId: 'love_languages', text: 'ACTS OF GENTLE SERVICE', difficulty: 'medium', clue: 'Bringing you tea before you even ask' },
  { id: 'll_04', categoryId: 'love_languages', text: 'GIVING THOUGHTFUL GIFTS', difficulty: 'medium', clue: 'Little tokens that show I was thinking of you' },
  { id: 'll_05', categoryId: 'love_languages', text: 'HOLDING HANDS EVERYWHERE', difficulty: 'easy', clue: 'Physical closeness wherever we walk' },

  { id: 'la_01', categoryId: 'little_adventures', text: 'ROAD TRIP PLAYLIST', difficulty: 'easy', clue: 'Songs on blast as we drive down the highway' },
  { id: 'la_02', categoryId: 'little_adventures', text: 'GETTING LOST TOGETHER', difficulty: 'easy', clue: 'The best way to discover hidden streets' },
  { id: 'la_03', categoryId: 'little_adventures', text: 'WEEKEND CABIN IN THE WOODS', difficulty: 'medium', clue: 'A cozy escape away from city noise' },
  { id: 'la_04', categoryId: 'little_adventures', text: 'CHASING GOLDEN HOUR SUNSETS', difficulty: 'tricky', clue: 'Racing to see the orange and pink skies' },
  { id: 'la_05', categoryId: 'little_adventures', text: 'HOT CHOCOLATE BY THE FIREPLACE', difficulty: 'medium', clue: 'Marshmallows and crackling logs on chilly nights' },

  { id: 'cc_01', categoryId: 'cute_compliments', text: 'YOUR LAUGH IS MY FAVORITE SOUND', difficulty: 'medium', clue: 'The sweetest melody in any room' },
  { id: 'cc_02', categoryId: 'cute_compliments', text: 'YOU MAKE MY HEART FLUTTER', difficulty: 'easy', clue: 'Butterflies every time you walk in' },
  { id: 'cc_03', categoryId: 'cute_compliments', text: 'YOU LIGHT UP MY ENTIRE WORLD', difficulty: 'easy', clue: 'Shining brighter than city skylines' },
  { id: 'cc_04', categoryId: 'cute_compliments', text: 'MY FAVORITE PERSON FOREVER', difficulty: 'easy', clue: 'The one I choose every single day' },
  { id: 'cc_05', categoryId: 'cute_compliments', text: 'BEAUTIFUL INSIDE AND OUT', difficulty: 'medium', clue: 'A heart of pure gold and a radiant soul' },

  { id: 'mm_01', categoryId: 'movie_music', text: 'POPCORN UNDER THE BLANKET', difficulty: 'easy', clue: 'Crunchy movie snacks shared while snuggling' },
  { id: 'mm_02', categoryId: 'movie_music', text: 'OUR SPECIAL COUPLE SONG', difficulty: 'easy', clue: 'The track that always makes us smile together' },
  { id: 'mm_03', categoryId: 'movie_music', text: 'ACOUSTIC GUITAR SERENADE', difficulty: 'medium', clue: 'Soft chords strummed just for you' },
  { id: 'mm_04', categoryId: 'movie_music', text: 'FRONT ROW TICKETS TO DREAMS', difficulty: 'tricky', clue: 'Sharing VIP seats to our biggest hopes' }
];

export const MAX_MISTAKES = 6;
export const MAX_HINTS = 2;

export function normalizeGuess(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().toUpperCase();
  if (trimmed.length !== 1) return null;
  if (trimmed >= 'A' && trimmed <= 'Z') {
    return trimmed;
  }
  return null;
}

export function getPhraseLetters(phrase) {
  if (!phrase) return [];
  const set = new Set();
  for (const ch of phrase.toUpperCase()) {
    if (ch >= 'A' && ch <= 'Z') {
      set.add(ch);
    }
  }
  return Array.from(set);
}

export function getVisiblePhrase(phrase, guessedLetters) {
  if (!phrase) return '';
  const guessedSet = new Set((guessedLetters || []).map(l => String(l).toUpperCase()));
  const chars = [];
  for (let i = 0; i < phrase.length; i++) {
    const ch = phrase[i];
    const upper = ch.toUpperCase();
    if (upper >= 'A' && upper <= 'Z') {
      if (guessedSet.has(upper)) {
        chars.push(ch);
      } else {
        chars.push('_');
      }
    } else {

      chars.push(ch);
    }
  }
  return chars.join('');
}

export function isPhraseSolved(phrase, guessedLetters) {
  if (!phrase) return false;
  const guessedSet = new Set((guessedLetters || []).map(l => String(l).toUpperCase()));
  for (const ch of phrase.toUpperCase()) {
    if (ch >= 'A' && ch <= 'Z') {
      if (!guessedSet.has(ch)) {
        return false;
      }
    }
  }
  return true;
}

export function getUnrevealedLetters(phrase, guessedLetters) {
  if (!phrase) return [];
  const guessedSet = new Set((guessedLetters || []).map(l => String(l).toUpperCase()));
  const unrevealed = new Set();
  for (const ch of phrase.toUpperCase()) {
    if (ch >= 'A' && ch <= 'Z' && !guessedSet.has(ch)) {
      unrevealed.add(ch);
    }
  }
  return Array.from(unrevealed);
}

export function countUnrevealedLetters(phrase, guessedLetters) {
  return getUnrevealedLetters(phrase, guessedLetters).length;
}

export function selectPhrase({ categoryId, difficulty, excludePhraseId } = {}) {
  let candidates = HANGMAN_PHRASES;
  if (categoryId) {
    candidates = candidates.filter(p => p.categoryId === categoryId);
  }
  if (difficulty) {
    const diffCandidates = candidates.filter(p => p.difficulty === difficulty);
    if (diffCandidates.length > 0) candidates = diffCandidates;
  }
  if (excludePhraseId && candidates.length > 1) {
    candidates = candidates.filter(p => p.id !== excludePhraseId);
  }
  if (candidates.length === 0) candidates = HANGMAN_PHRASES;
  const index = Math.floor(Math.random() * candidates.length);
  return candidates[index];
}

export function maskRoundSnapshot(round) {
  if (!round) return null;
  const isTerminal = ['solved', 'out_of_chances', 'forfeited'].includes(round.status);
  const guessed = Array.isArray(round.guessed_letters)
    ? round.guessed_letters
    : JSON.parse(round.guessed_letters || '[]');

  const visiblePhrase = getVisiblePhrase(round.phrase_secret, guessed);
  const unrevealedCount = countUnrevealedLetters(round.phrase_secret, guessed);

  return {
    roundId: round.id || round.round_id,
    roomId: round.couple_room_id || round.room_id,
    createdBy: round.created_by,
    mode: round.mode,
    categoryId: round.category_id,
    difficulty: round.difficulty,
    clue: round.clue || null,
    visiblePhrase,
    guessedLetters: guessed,
    mistakesUsed: round.mistakes_used,
    maxMistakes: round.max_mistakes,
    remainingMistakes: Math.max(0, round.max_mistakes - round.mistakes_used),
    hintsUsed: round.hints_used,
    maxHints: round.max_hints,
    remainingHints: Math.max(0, round.max_hints - round.hints_used),
    activePlayerId: round.active_participant_id || round.active_player_id || null,
    status: round.status,
    winnerTeam: round.winner_team || null,
    version: round.version,
    startedAt: round.started_at,
    endedAt: round.ended_at || null,
    unrevealedCount,

    fullPhrase: isTerminal ? round.phrase_secret : null
  };
}
