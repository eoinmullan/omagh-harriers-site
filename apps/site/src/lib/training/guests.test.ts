import { describe, expect, it } from 'vitest';
import { guestsFound, guestsTab, guestsToShow, likelyAlready, planNewGuest, type Guest } from './guests';

const kelly: Guest = { id: 'g1', firstName: 'Jack', surname: 'Kelly' };
const okane: Guest = { id: 'g2', firstName: 'Orla', surname: "O'Kane" };
const burns: Guest = { id: 'g3', firstName: 'Siobhán', surname: 'Burns' };
const otherKelly: Guest = { id: 'g4', firstName: 'Jack', surname: 'Kelly' };
const everyone = [okane, kelly, burns];

describe('guestsToShow', () => {
  it('orders by surname, like everyone else on the screen', () => {
    expect(guestsToShow(everyone).map((g) => g.id)).toEqual(['g3', 'g1', 'g2']);
  });

  it('forgives the apostrophe', () => {
    expect(guestsToShow(everyone, 'okane').map((g) => g.id)).toEqual(['g2']);
  });

  it('forgives a fada', () => {
    expect(guestsToShow(everyone, 'siobhan').map((g) => g.id)).toEqual(['g3']);
  });

  it('shows everyone when nothing is typed', () => {
    expect(guestsToShow(everyone, '  ')).toHaveLength(3);
  });
});

describe('guestsFound', () => {
  it('finds guests by name, by surname', () => {
    expect(guestsFound([okane, kelly, burns, otherKelly], 'kel').map((g) => g.id)).toEqual(['g1', 'g4']);
  });

  it('finds nobody until something is typed', () => {
    expect(guestsFound(everyone, '  ')).toEqual([]);
  });
});

describe('planNewGuest', () => {
  const adult = { firstName: ' Jack ', surname: ' Kelly ', under18: false, contactName: '', contactPhone: '' };
  const child = { ...adult, firstName: 'Orla', under18: true, contactName: ' Mary Kelly ', contactPhone: ' 07700 900123 ' };

  it('takes an adult with no contact', () => {
    const plan = planNewGuest(adult);

    expect(plan).toEqual({
      args: { p_first_name: 'Jack', p_surname: 'Kelly', p_under_18: false, p_contact_name: null, p_contact_phone: null },
    });
  });

  it('takes an adult with a contact', () => {
    const plan = planNewGuest({ ...adult, contactName: 'Ann Kelly', contactPhone: '07700 900456' });

    expect(plan).toEqual({
      args: { p_first_name: 'Jack', p_surname: 'Kelly', p_under_18: false, p_contact_name: 'Ann Kelly', p_contact_phone: '07700 900456' },
    });
  });

  it('takes a child with a parent', () => {
    const plan = planNewGuest(child);

    expect(plan).toEqual({
      args: { p_first_name: 'Orla', p_surname: 'Kelly', p_under_18: true, p_contact_name: 'Mary Kelly', p_contact_phone: '07700 900123' },
    });
  });

  it('asks for both halves of a name', () => {
    expect(planNewGuest({ ...adult, surname: '' })).toEqual({ problem: 'A guest needs a first name and a surname.' });
    expect(planNewGuest({ ...adult, firstName: '' })).toEqual({ problem: 'A guest needs a first name and a surname.' });
  });

  it("asks for a parent's name and number for a child", () => {
    const problem = { problem: "Orla is under 18, so we need a parent or guardian's name and number." };

    expect(planNewGuest({ ...child, contactName: '' })).toEqual(problem);
    expect(planNewGuest({ ...child, contactPhone: ' ' })).toEqual(problem);
  });

  it("asks for both halves of an adult's contact", () => {
    expect(planNewGuest({ ...adult, contactName: 'Ann Kelly' })).toEqual({ problem: 'An emergency contact needs a name and a number.' });
    expect(planNewGuest({ ...adult, contactPhone: '07700 900456' })).toEqual({ problem: 'An emergency contact needs a name and a number.' });
  });

  it('refuses a number too short to dial', () => {
    const plan = planNewGuest({ ...child, contactPhone: '0770' });

    expect(plan).toEqual({ problem: 'That number looks too short. Check it with them.' });
  });

  it('does not refuse a name already on file — two Jack Kellys are allowed', () => {
    const plan = planNewGuest(adult);

    expect('args' in plan).toBe(true);
  });
});

describe('likelyAlready', () => {
  it('offers the guest already on file before one is added again', () => {
    expect(likelyAlready([kelly, burns], 'Jack', 'Kelly').map((g) => g.id)).toEqual(['g1']);
  });

  it('offers both when two people really do share a name', () => {
    expect(likelyAlready([kelly, otherKelly], 'Jack', 'Kelly').map((g) => g.id)).toEqual([
      'g1',
      'g4',
    ]);
  });

  it('matches on a surname typed on its own, before the first name is in', () => {
    expect(likelyAlready([kelly, burns], '', 'Kelly').map((g) => g.id)).toEqual(['g1']);
  });

  it('forgives the spelling that made one person into three', () => {
    expect(likelyAlready([okane], 'Orla', 'OKane').map((g) => g.id)).toEqual(['g2']);
  });

  it('offers nothing before anything is typed', () => {
    expect(likelyAlready([kelly], '', '')).toEqual([]);
  });

  it('offers nobody when the name is genuinely new', () => {
    expect(likelyAlready([kelly, burns], 'Mary', 'Devlin')).toEqual([]);
  });
});

describe('guestsTab', () => {
  const lapsedAoife = { id: 'm-aoife', firstName: 'Aoife', surname: 'Burns', principalId: 'p-burns', lapsed: true };
  const lapsedPat = { id: 'm-pat', firstName: 'Pat', surname: 'Doyle', principalId: 'p-doyle', lapsed: true };
  const member = { id: 'm-cian', firstName: 'Cian', surname: 'Kelly', principalId: 'p-kelly' };
  const base = {
    guests: everyone,
    members: [lapsedAoife, lapsedPat, member],
    guestsHere: new Set<string>(),
    membersHere: new Set<string>(),
    usuals: new Set(['m-aoife', 'm-cian']),
    recentGuests: new Set(['g1']),
    recentMembers: new Set(['m-pat', 'm-cian']),
  };

  it("puts tonight's guests and lapsed members first, by surname", () => {
    const tab = guestsTab({ ...base, guestsHere: new Set(['g2']), membersHere: new Set(['m-aoife', 'm-cian']) });

    expect(tab.tonight).toEqual([
      { kind: 'member', member: lapsedAoife },
      { kind: 'guest', guest: okane },
    ]);
  });

  it('keeps the list short without a search: lapsed members and guests seen in the last eight weeks', () => {
    const tab = guestsTab(base);

    expect(tab.lapsed).toEqual([lapsedPat]);
    expect(tab.previous).toEqual([kelly]);
  });

  it("lists this squad's lapsed Usuals when the snapshot predates recent members", () => {
    const tab = guestsTab({ ...base, recentMembers: undefined });

    expect(tab.lapsed).toEqual([lapsedAoife]);
  });

  it('searches every guest and lapsed member', () => {
    const tab = guestsTab({ ...base, term: 'burns' });

    expect(tab.lapsed).toEqual([lapsedAoife]);
    expect(tab.previous).toEqual([burns]);
  });

  it('shows every guest when the snapshot predates recent guests', () => {
    const tab = guestsTab({ ...base, recentGuests: undefined });

    expect(tab.previous.map((guest) => guest.id)).toEqual(['g3', 'g1', 'g2']);
  });
});
