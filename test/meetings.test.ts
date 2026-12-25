import { isMeetingLink, Meetings, sameMeeting, type MeetingOf } from '../src/main/meetings.js';

const link = 'https://meet.example.com/r/abc?t=secret';
const call = '11111111-1111-4111-8111-111111111111';
const ofCall = { call };
const ofHuddle = { huddle: '22222222-2222-4222-8222-222222222222' };

function setup() {
  const opened: string[] = [];
  let now = 1_000;
  const meetings = new Meetings(
    (address) => opened.push(address),
    () => now,
    60_000,
  );
  return { meetings, opened, later: (ms: number) => (now += ms) };
}

describe('meetings', () => {
  it.each([
    [link, true],
    ['http://localhost:5173/r/abc', true],
    ['http://meet.example.com/r/abc', false],
    ['https://user:pw@meet.example.com/', false],
    ['javascript:alert(1)', false],
    ['file:///etc/passwd', false],
    ['nexus-app://app/', false],
    ['https://meet.example.com/a b', false],
    [`https://meet.example.com/${'a'.repeat(2048)}`, false],
    [42, false],
  ])('%s is a meeting link: %s', (value, expected) => {
    expect(isMeetingLink(value)).toBe(expected);
  });

  it('opens by itself after a call or accept on this device', () => {
    const { meetings, opened } = setup();
    meetings.expect();
    meetings.learned(link, new AbortController().signal, ofCall);
    expect(opened).toEqual([link]);
    // Once: the next answer with the same link (the client asks again) opens nothing more.
    meetings.learned(link, new AbortController().signal, ofCall);
    expect(opened).toEqual([link]);
  });

  it('without a call or accept just now, only on request', () => {
    const { meetings, opened, later } = setup();
    meetings.expect();
    later(60_001);
    meetings.learned(link, new AbortController().signal, ofCall);
    expect(opened).toEqual([]);
    expect(meetings.request(link)).toBe(true);
    expect(opened).toEqual([link]);
  });

  it('not after the call or accept has failed', () => {
    const { meetings, opened } = setup();
    meetings.expect();
    meetings.cancel();
    meetings.learned(link, new AbortController().signal, ofCall);
    expect(opened).toEqual([]);
  });

  it('the window cannot open other addresses', () => {
    const { meetings, opened } = setup();
    expect(meetings.request('https://evil.example.com/')).toBe(false);
    meetings.learned('javascript:alert(1)', new AbortController().signal, ofCall);
    expect(meetings.request('javascript:alert(1)')).toBe(false);
    expect(opened).toEqual([]);
  });

  it('a link is forgotten when its sign-in ends', () => {
    const { meetings, opened } = setup();
    const lifetime = new AbortController();
    meetings.learned(link, lifetime.signal, ofCall);
    lifetime.abort();
    expect(meetings.request(link)).toBe(false);
    meetings.expect();
    meetings.learned(link, lifetime.signal, ofCall);
    expect(opened).toEqual([]);
  });

  it('a new meeting opens only on request, and does not take the place of a call', () => {
    const { meetings, opened } = setup();
    const lifetime = new AbortController().signal;
    const created = 'https://meet.example.com/r/new';
    meetings.expect();
    meetings.created(created, lifetime);
    expect(opened).toEqual([]);
    meetings.learned(link, lifetime, ofCall);
    expect(opened).toEqual([link]);
    expect(meetings.request(created)).toBe(true);
    expect(meetings.request(link)).toBe(true);
    expect(opened).toEqual([link, created, link]);
  });

  it('the link of an earlier call is forgotten with the next one', () => {
    const { meetings } = setup();
    const lifetime = new AbortController().signal;
    const next = 'https://meet.example.com/r/next';
    meetings.learned(link, lifetime, ofCall);
    meetings.learned(next, lifetime, ofCall);
    expect(meetings.request(link)).toBe(false);
    expect(meetings.request(next)).toBe(true);
  });

  it('a meeting opens as the meeting of its call; another call being ready forgets it', () => {
    const calls: (MeetingOf | null)[] = [];
    const kept: (string | null)[] = [];
    const meetings = new Meetings((_link, of) => calls.push(of), undefined, undefined, {
      keepOnly: (ready) => kept.push(ready),
      departure: () => 'closeOrReturn',
    });
    const lifetime = new AbortController().signal;
    meetings.learned(link, lifetime, ofCall);
    meetings.created('https://meet.example.com/r/new', lifetime);
    expect(meetings.request(link)).toBe(true);
    expect(meetings.request('https://meet.example.com/r/new')).toBe(true);
    expect(calls).toEqual([ofCall, null]);
    expect(meetings.departure).toBe('closeOrReturn');

    meetings.current(call, 1, lifetime);
    expect(meetings.request(link)).toBe(true);
    meetings.current(null, 2, lifetime);
    expect(kept).toEqual([call, null]);
    expect(meetings.request(link)).toBe(false);
  });

  it('follows only newer answers within a sign-in: a late older one closes and opens nothing', () => {
    const kept: (string | null)[] = [];
    const opened: (MeetingOf | null)[] = [];
    const meetings = new Meetings((_link, of) => opened.push(of), undefined, undefined, {
      keepOnly: (ready) => kept.push(ready),
    });
    const lifetime = new AbortController().signal;
    meetings.current(call, 4, lifetime); // Ready.
    meetings.current(null, 3, lifetime); // Late: still provisioning at 3.
    expect(kept).toEqual([call]);
    meetings.current(call, 4, lifetime); // The same again changes nothing new.
    meetings.current(null, 5, lifetime); // A real end.
    expect(kept).toEqual([call, call, null]);

    // A late join of the call that has ended: no link, nothing opens.
    meetings.expect();
    meetings.learned(link, lifetime, ofCall);
    expect(opened).toEqual([]);
    expect(meetings.request(link)).toBe(false);

    // A new sign-in begins again, whatever revision it starts with.
    const next = new AbortController().signal;
    meetings.current('other', 1, next);
    expect(kept).toEqual([call, call, null, 'other']);
  });

  it('a join answered before any answer about the ready call opens as before', () => {
    const opened: (MeetingOf | null)[] = [];
    const meetings = new Meetings((_link, of) => opened.push(of));
    const lifetime = new AbortController().signal;
    meetings.expect();
    meetings.learned(link, lifetime, ofCall);
    expect(opened).toEqual([ofCall]);
  });

  it('the meeting of a huddle opens like that of a call, and no answer about calls forgets it', () => {
    const opened: (MeetingOf | null)[] = [];
    const meetings = new Meetings((_link, of) => opened.push(of));
    const lifetime = new AbortController().signal;
    const huddle = 'https://meet.example.com/r/huddle';
    meetings.learned(huddle, lifetime, ofHuddle);
    expect(opened).toEqual([]); // Not asked for here: only on request.
    meetings.expect();
    meetings.learned(huddle, lifetime, ofHuddle);
    expect(opened).toEqual([ofHuddle]);
    meetings.current(null, 1, lifetime);
    expect(meetings.request(huddle)).toBe(true);
    expect(opened).toEqual([ofHuddle, ofHuddle]);
  });

  it('names the same meeting only for the same call or huddle', () => {
    expect(sameMeeting(ofCall, { call })).toBe(true);
    expect(sameMeeting(ofHuddle, { ...ofHuddle })).toBe(true);
    expect(sameMeeting(ofCall, { huddle: call })).toBe(false);
    expect(sameMeeting(null, null)).toBe(false);
  });
});
