# EcfcMusic Android Expo module

The module exposes one process-wide Media3 playback session through the
`EcfcMusic` Expo module. `playQueue` accepts tracks shaped as:

```ts
type Track = {
  id: string;
  source: 'ONLINE' | 'LOCAL';
  uri: string;
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  headers?: Record<string, string>;
  maxDuration?: number;
};
```

The public methods are:

- `setIdentity(ownerId: string | null)`
- `playQueue(tracks: Track[], index: number, expectedOwnerId: string | null)`
- `updateQueue(tracks: Track[], index: number, expectedOwnerId: string | null)`
- `command({ name, value?, tracks?, index? }, expectedOwnerId: string | null)`
- `getState()`
- `getLibrary()`
- `importAudio()`
- `removeLocal(id)`
- `getPendingEvents(ownerId)`
- `ackEvents(ownerId, ids)`
- `rejectEvents(ownerId, ids)` (archive rejected intervals separately)

State positions and durations are seconds. Pending events use ISO timestamps
and contain only aggregate listening data. Local events never carry a title,
path, hash, artwork path, or song ID.

Online media is HTTPS-only. Public previews may use an HTTPS URL returned by
the existing API (first-party `media.ecfc.fans` is preferred). Sensitive
headers are accepted only for the exact first-party endpoint
`https://ecfc.fans/api/music/songs/<id>/playback/audio`; HTTP, credentials in
the URL, and headers on public/CDN URLs are rejected. Per-track headers remain
in memory and are never persisted.

Commands are checked against their captured owner on the Android main thread before execution, including queued service starts. The native Tracker uses ListeningAccountingEngine, which is exercised by the module JVM tests. Real device notification/lockscreen/SAF/codec behavior remains a separate acceptance step.
