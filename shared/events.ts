// The /api/events contract, shared by the server function and the client.
// Types only: always load this with `import type`.

export interface CalendarEvent {
    id: string;
    title: string;
    allDay: boolean;
    // ISO datetimes, or "YYYY-MM-DD" for all-day events (whose end is exclusive)
    start: string;
    end: string;
    location: string;
    description: string;
    htmlLink?: string;
    recurringEventId: string | null;
}

export interface EventsResponse {
    events: CalendarEvent[];
    subscribeUrl: string;
}
