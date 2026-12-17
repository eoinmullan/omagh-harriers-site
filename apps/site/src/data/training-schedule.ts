import type { JuniorSession, SeniorSession, TrainingSchedule } from '../lib/training/schedule';

/**
 * Club training times, oldest period first.
 *
 * Every period needs an explicit end date. Once the last one lapses the site keeps
 * showing it, but adds a note telling visitors the times may have been updated since —
 * so extend or replace the final period before its end date to keep that note away.
 *
 * A group with no sessions must say why, via `notice`.
 */
export const juniorAgeRequirement = 'Juniors must be aged 8+.';

const winterSeniorSessions: SeniorSession[] = [
  { when: 'Tuesday, 6:45pm', where: 'Omagh Leisure Complex' },
  { when: 'Thursday, 6:45pm', where: 'Youth Sport' },
  { when: 'Sunday mornings', where: 'Group long runs, various locations, check WhatsApp' },
];

const winterJuniorSessions: JuniorSession[] = [
  { group: 'Endurance Group', when: 'Monday, 6:00pm - 7:00pm', where: 'OLC' },
  { group: 'Track & Field', when: 'Monday, 6:00pm - 7:30pm', where: 'Youth Sport' },
  { group: 'Endurance Group', when: 'Thursday, 6:00pm - 7:00pm', where: 'Youth Sport' },
  { group: 'Track & Field', when: 'Thursday, 6:00pm - 7:00pm', where: 'Youth Sport' },
];

const juniorsOffForChristmas = 'Off for Christmas. Back on Thursday 7 January.';

export const trainingSchedule: TrainingSchedule = [
  {
    start: '2026-07-01',
    end: '2026-07-31',
    senior: {
      sessions: [
        { when: 'Tuesday, 6:30pm', where: 'Omagh Leisure Complex' },
        { when: 'Thursday, 6:30pm', where: 'Youth Sport Omagh' },
        { when: 'Sunday mornings', where: 'Group long runs, various locations, check WhatsApp' },
      ],
    },
    junior: {
      notice: 'Taking a break for July — back in August.',
      sessions: [],
    },
  },
  {
    start: '2026-08-01',
    end: '2026-09-30',
    senior: {
      sessions: [
        { when: 'Tuesday, 6:30pm', where: 'Omagh Leisure Complex' },
        { when: 'Thursday, 6:30pm', where: 'Youth Sport Omagh' },
        { when: 'Sunday mornings', where: 'Group long runs, various locations, check WhatsApp' },
      ],
    },
    junior: {
      sessions: [
        { group: 'All Juniors', when: 'Monday, 6:00pm', where: 'OLC, Donnelly\'s Holm or Arelston Park' },
        { group: 'All Juniors', when: 'Wednesday, 6:00pm', where: 'OLC, Donnelly\'s Holm or Arelston Park' },
      ],
    },
  },
  {
    start: '2026-10-01',
    end: '2026-12-17',
    senior: { sessions: winterSeniorSessions },
    junior: { sessions: winterJuniorSessions },
  },
  {
    start: '2026-12-18',
    end: '2026-12-22',
    senior: {
      notice: 'Last session before Christmas is Tuesday 22 December. Back on Tuesday 5 January.',
      sessions: winterSeniorSessions,
    },
    junior: { notice: juniorsOffForChristmas, sessions: winterJuniorSessions },
  },
  {
    start: '2026-12-23',
    end: '2027-01-04',
    senior: {
      notice: 'Off for Christmas. Back on Tuesday 5 January.',
      sessions: winterSeniorSessions,
    },
    junior: { notice: juniorsOffForChristmas, sessions: winterJuniorSessions },
  },
  {
    start: '2027-01-05',
    end: '2027-01-06',
    senior: { sessions: winterSeniorSessions },
    junior: { notice: juniorsOffForChristmas, sessions: winterJuniorSessions },
  },
  {
    start: '2027-01-07',
    end: '2027-02-28',
    senior: { sessions: winterSeniorSessions },
    junior: { sessions: winterJuniorSessions },
  },
];
