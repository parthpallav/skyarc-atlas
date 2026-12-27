# Map ad schedule and Backoffice: design

Status: waiting for owner approval. 2026-12-27.

## Intent
The team controls what every screen shows on the map, per screen and per slot, with dates.
Advertisers later see their own ads go live on the map. Scale today: 13 locations, 16 screens.

## Goals
- Artwork per **screen** and per slot, with a start and end date.
- A slot takes an image, a GIF or a video.
- Change a board in three actions: click it, drop an image, done (saves by itself).
- A Backoffice Admin role for site data, map settings and the schedule.
- Set a site's position from the phone's GPS, as well as by hand.

## Non-goals
- Proof of play. The map shows what is scheduled, not what the physical screen is playing.
- Linking to bookings. The schedule is kept by hand (owner's choice).
- Sound. Videos play muted.

## Approaches
| | How | Trade-off |
|---|---|---|
| A. From bookings | Artwork attached to a booking | Dates entered once; every ad needs a booking |
| **B. Own schedule (chosen)** | Backoffice enters artwork and dates | Can be switched at any time; can drift from what was sold |

## Schedule
One entry = screen, slot number, artwork, fit (fit/fill/stretch), seconds, brand name,
advertiser organisation (optional), start date, end date (optional = until changed).

- Dates are whole days in India time; start and end days are both included.
- Two entries cannot overlap on the same screen and slot. The save is rejected, naming the clash.
- A slot with nothing live shows the Skyarc board.
- Open maps refresh every 30 seconds, so a change appears without reloading.
- The map is sent only what is live now. Past and future entries are for Backoffice only.
- Existing logos move to the location's first screen, starting today, with no end date.
- On the pole, the first screen (by label) is the left face and the second is the right.

## Images, GIFs and videos

| Type | Formats | Largest file (my call) |
|---|---|---|
| Image | PNG, JPEG, WebP | 5 MB |
| GIF | GIF | 10 MB |
| Video | MP4 (H.264), WebM | 20 MB, up to 30 seconds |

- Files go to the file storage Atlas already uses (R2), not into the database.
- A video plays muted for its slot's seconds, and repeats if it is shorter.
- To keep the map fast, only the selected board and the largest few on screen move
  (at most 4). The others show the first frame.
- A still first frame is saved at upload, so a board is never blank while loading.
- Needs: the R2 bucket must allow the Atlas web address (CORS), or the map cannot draw the file.
- A file that cannot be played is rejected at upload, with the reason.

## Editing
Click a board on the map. A side panel lists its screens and slots:

    Trikon Baug LED                    [Use my GPS]
    Screen A  [MANGO] [KIWI] [ + ] [ + ]
    Screen B  [ + ]   [ + ]  [ + ] [ + ]

- Drop or pick an image, GIF or video on a slot: it saves at once, live from today, no end date.
- Click a filled slot to change dates, brand, fit or seconds, or remove it.
- A date control at the top previews the map on any day.
- Undo for the last change.

The long "Our sites" list is replaced by this panel. City theme and main places stay on the
Customise page.

## Backoffice Admin (my call; please check)
| Can | Cannot |
|---|---|
| Add and edit locations and screens, set GPS | Manage users or roles |
| Manage the map schedule and map settings | See or change pricing and finance |

Admins and Super admins can do everything a Backoffice Admin can.

## Who sees what (my call; please check)
- Team: everything.
- Advertiser login: their own artwork and dates. Other booked slots show a plain "Booked" board.
- Vendors and everyone else: Skyarc boards only.

## GPS
"Use my current location" on the site's edit panel, for someone standing at the site. It shows
the accuracy in metres, warns above 30 m, and saves only after confirmation. The pin can also be
dragged. Phone browsers allow this only over HTTPS, so it needs the deployed app, not a local one.

## Build order
1. Schedule per screen, with the click-the-board panel.
2. Backoffice Admin role.
3. GPS capture.
4. Advertiser view.

Each step is usable on its own.

## Left to the builder
Table and route names, panel layout details, how GIF frames are decoded.
