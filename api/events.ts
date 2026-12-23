// Vercel function: proxies the Google Calendar API so the key stays server-side.
// GET /api/events?timeMin=<ISO>&timeMax=<ISO>  ->  { events, subscribeUrl }

import type { CalendarEvent, EventsResponse } from "../shared/events.js";

// The parts of Google's event resource used here
interface GoogleEventTime {
    date?: string;      // all-day events
    dateTime?: string;  // timed events
}
interface GoogleEvent {
    id: string;
    status?: string;
    summary?: string;
    description?: string;
    location?: string;
    htmlLink?: string;
    recurringEventId?: string;
    start?: GoogleEventTime;
    end?: GoogleEventTime;
}

const MAX_RANGE_MS = 62 * 24 * 60 * 60 * 1000;  // a month grid is 6 weeks, plus slack

function json(body: EventsResponse | { error: string }, status = 200, headers: Record<string, string> = {}) {
    return Response.json(body, { status, headers });
}

// null for events without a start or end, which can't be placed on a calendar
function toCalendarEvent(item: GoogleEvent): CalendarEvent | null {
    // All-day events give "YYYY-MM-DD" with an exclusive end date
    const start = item.start?.dateTime ?? item.start?.date;
    const end = item.end?.dateTime ?? item.end?.date;
    if (!start || !end) return null;
    return {
        id: item.id,
        title: item.summary || "(No title)",
        allDay: !item.start?.dateTime,
        start,
        end,
        location: item.location ?? "",
        description: toPlainText(item.description),
        htmlLink: item.htmlLink,
        recurringEventId: item.recurringEventId ?? null,
    };
}

const ENTITIES: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
    ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·",
    ntilde: "ñ", Ntilde: "Ñ", eacute: "é", Eacute: "É",
};

// Unknown or invalid entities are left as written
function decodeEntity(entity: string, name: string) {
    if (!name.startsWith("#")) return ENTITIES[name] ?? entity;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    if (!(code > 0 && code <= 0x10ffff)) return entity;
    return code === 160 ? " " : String.fromCodePoint(code);
}

// Keeps a link's address: "sign up here (https://...)", or just the text if it already shows it
function flattenLink(_tag: string, _quote: string, href: string, content: string) {
    const text = content.replace(/<[^>]+>/g, "").trim();
    const bare = (url: string) => url.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    if (!/^https?:\/\//i.test(href)) return content;
    if (!text || bare(text) === bare(href)) return href;
    return `${text} (${href})`;
}

// Google descriptions are HTML; flatten to plain text, keeping line breaks and links
function toPlainText(html = "") {
    return html
        .replace(/<a\s[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>(.*?)<\/a>/gis, flattenLink)
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|li)>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        // One pass, so text like "&amp;lt;" is only decoded once
        .replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, decodeEntity)
        .trim();
}

export async function GET(request: Request) {
    const apiKey = process.env.CALENDAR_API_KEY?.trim();
    const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
    if (!apiKey || !calendarId) {
        return json({ error: "Calendar is not configured" }, 500);
    }

    const params = new URL(request.url).searchParams;
    const timeMin = new Date(params.get("timeMin") ?? "");
    const timeMax = new Date(params.get("timeMax") ?? "");
    const rangeMs = timeMax.getTime() - timeMin.getTime();  // NaN if either date is invalid
    if (isNaN(rangeMs) || rangeMs <= 0 || rangeMs > MAX_RANGE_MS) {
        return json({ error: "Invalid timeMin/timeMax" }, 400);
    }

    const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`);
    url.search = new URLSearchParams({
        key: apiKey,
        singleEvents: "true",  // expands recurring meetings into individual events
        orderBy: "startTime",
        timeZone: "America/Los_Angeles",
        maxResults: "250",
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
    }).toString();

    let data: { items?: GoogleEvent[] };
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Google responded ${res.status}`);
        data = await res.json() as { items?: GoogleEvent[] };
    } catch (err) {
        console.error("Calendar fetch failed:", err instanceof Error ? err.message : err);
        return json({ error: "Couldn't load events" }, 502);
    }

    const events = (data.items ?? [])
        .filter((item) => item.status !== "cancelled")
        .map(toCalendarEvent)
        .filter((event) => event !== null);

    return json(
        {
            events,
            subscribeUrl: `https://calendar.google.com/calendar/u/0?cid=${Buffer.from(calendarId).toString("base64")}`,
        },
        200,
        { "Cache-Control": "s-maxage=300, stale-while-revalidate=600" },
    );
}
