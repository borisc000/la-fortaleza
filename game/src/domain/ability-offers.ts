export type OfferCategory = 'stat' | 'develop' | 'learn' | 'affinity';
export type OfferCandidate = Readonly<{
  key: string;
  category: OfferCategory;
  milestone?: string;
  investment?: number;
}>;
export type OfferHistory = Readonly<{ withoutLearning: number; withoutAffinity: number }>;
export type AbilityOffer = Readonly<{
  id: number;
  revision: number;
  cards: readonly OfferCandidate[];
  nextHistory: OfferHistory;
}>;
type OfferContents = Pick<AbilityOffer, 'cards' | 'nextHistory'>;

/** Receives already eligible candidates. Actual stat/affinity effects belong to Progression. */
export class AbilityOffers {
  private pending?: AbilityOffer;
  private sequence = 0;
  private nextId = 0;
  private history: OfferHistory = { withoutLearning: 0, withoutAffinity: 0 };
  private closed = false;
  private readonly seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  open(revision: number, eligible: readonly OfferCandidate[]): AbilityOffer | undefined {
    if (this.closed) return;
    if (this.pending) return this.pending;
    this.sequence++;
    const { unique, cards } = this.roll(eligible, 0);
    this.pending = this.issue(revision, this.contents(cards, unique));
    return this.pending;
  }
  canRenew(revision: number, eligible: readonly OfferCandidate[]) {
    return !!this.renewal(revision, eligible);
  }
  renew(revision: number, eligible: readonly OfferCandidate[]): boolean {
    const contents = this.renewal(revision, eligible);
    if (!contents) return false;
    this.pending = this.issue(revision, contents);
    return true;
  }
  private issue(revision: number, contents: OfferContents): AbilityOffer {
    return Object.freeze({ id: ++this.nextId, revision, ...contents });
  }
  private affinityDue(affinity: OfferCandidate | undefined) {
    return !!affinity && this.history.withoutAffinity >= (affinity.key === 'affinity' ? 2 : 3);
  }
  private roll(eligible: readonly OfferCandidate[], salt: number) {
    const unique = [...new Map(eligible.map(c => [c.key, Object.freeze({ ...c })])).values()];
    let random = (this.seed ^ (this.sequence * 0x9e3779b9) ^ salt) >>> 0;
    const draw = () => {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      return random / 4294967296;
    };
    for (let i = unique.length - 1; i > 0; i--) {
      const j = Math.floor(draw() * (i + 1));
      [unique[i], unique[j]] = [unique[j], unique[i]];
    }
    const cards: OfferCandidate[] = [];
    const add = (card: OfferCandidate | undefined) => {
      if (card && cards.length < 3 && !cards.some(c => c.key === card.key)) cards.push(card);
    };
    const pick = (category: OfferCategory) =>
      unique.find(c => c.category === category && !cards.some(x => x.key === c.key));
    const learn = pick('learn'),
      affinity = unique.find(c => c.key === 'affinity') ?? pick('affinity');
    const forceLearning = !!learn && (this.sequence === 1 || this.history.withoutLearning >= 2);
    const forceAffinity = this.affinityDue(affinity);
    if (forceLearning) add(learn);
    if (forceAffinity) add(affinity);
    const developments = unique.filter(c => c.category === 'develop');
    // An invested attack remains favored while lower-rank skills can still compete for the card.
    const weight = (c: OfferCandidate) => Math.max(1, Math.min(10, c.investment ?? 1));
    let developRoll = draw() * developments.reduce((sum, c) => sum + weight(c), 0);
    const development = developments.find(c => (developRoll -= weight(c)) < 0);
    const pair = development?.milestone
      ? unique.filter(c => c.category === 'develop' && c.milestone === development.milestone)
      : [];
    // A milestone always leaves room for an alternative; defer if both guarantees are due.
    if (pair.length === 2 && cards.length < 2) {
      pair.forEach(add);
      add(unique.find(c => c.milestone !== development!.milestone));
    } else {
      if (!forceAffinity) add(pick('stat'));
      if (!development?.milestone) add(development);
      const weights: [OfferCategory, number][] = [
        ['learn', 30],
        ['develop', 40],
        ['affinity', 20],
        ['stat', 10],
      ];
      while (cards.length < 3) {
        const available = weights.filter(([category]) =>
          unique.some(c => c.category === category && !c.milestone && !cards.some(x => x.key === c.key)),
        );
        if (!available.length) break;
        let roll = draw() * available.reduce((sum, [, weight]) => sum + weight, 0);
        const category = available.find(([, weight]) => (roll -= weight) < 0)![0];
        add(unique.find(c => c.category === category && !c.milestone && !cards.some(x => x.key === c.key)));
      }
    }
    return { unique, cards };
  }
  private contents(cards: OfferCandidate[], eligible: readonly OfferCandidate[]): OfferContents {
    const learn = eligible.some(c => c.category === 'learn');
    const affinity = eligible.find(c => c.key === 'affinity') ?? eligible.find(c => c.category === 'affinity');
    const nextHistory = Object.freeze({
      withoutLearning: !learn || cards.some(c => c.category === 'learn') ? 0 : this.history.withoutLearning + 1,
      withoutAffinity: !affinity || cards.some(c => c.key === affinity.key) ? 0 : this.history.withoutAffinity + 1,
    });
    return { cards: Object.freeze(cards), nextHistory };
  }
  private renewal(revision: number, eligible: readonly OfferCandidate[]): OfferContents | undefined {
    const previous = this.pending;
    if (this.closed || !previous || previous.revision !== revision || !previous.cards.length) return;
    const { unique, cards } = this.roll(eligible, 0x85ebca6b);
    const oldKeys = new Set(previous.cards.map(c => c.key));
    if (!unique.some(c => !oldKeys.has(c.key))) return;
    const size = previous.cards.length;
    const learningDue =
      (this.sequence === 1 || this.history.withoutLearning >= 2) && unique.some(c => c.category === 'learn');
    const affinity = unique.find(c => c.key === 'affinity') ?? unique.find(c => c.category === 'affinity');
    const valid = (offer: readonly OfferCandidate[]) =>
      offer.length === size &&
      offer.some(c => !oldKeys.has(c.key)) &&
      (!learningDue || offer.some(c => c.category === 'learn')) &&
      (!this.affinityDue(affinity) ||
        offer.some(c => (affinity?.key === 'affinity' ? c.key === 'affinity' : c.category === 'affinity'))) &&
      offer.every(c => !c.milestone || offer.some(other => other !== c && other.milestone === c.milestone));
    if (valid(cards)) return this.contents(cards, unique);

    // An independent weighted roll can repeat the same set. Search the at-most-three-card combinations to
    // distinguish an unlucky repeat from exhaustion. Seed order decides ties and a milestone stays paired.
    const search = (draft: OfferCandidate[], from: number): OfferCandidate[] | undefined => {
      if (draft.length === size) return valid(draft) ? draft : undefined;
      for (let i = from; i <= unique.length - (size - draft.length); i++) {
        const found = search([...draft, unique[i]], i + 1);
        if (found) return found;
      }
    };
    const alternate = search([], 0);
    return alternate ? this.contents(alternate, [...alternate, ...unique]) : undefined;
  }
  /** Validate before the owner's synchronous mutation, then commit only on success. */
  canChoose(id: number, key: string, revision: number) {
    return (
      !this.closed &&
      !!this.pending &&
      this.pending.id === id &&
      this.pending.revision === revision &&
      this.pending.cards.some(c => c.key === key)
    );
  }
  commit(id: number): boolean {
    if (this.closed || !this.pending || this.pending.id !== id) return false;
    this.history = this.pending.nextHistory;
    this.pending = undefined;
    return true;
  }
  stop() {
    this.closed = true;
    this.pending = undefined;
  }
  reset() {
    this.pending = undefined;
    this.history = { withoutLearning: 0, withoutAffinity: 0 };
    this.closed = false; /* IDs never reused. */
  }
}
