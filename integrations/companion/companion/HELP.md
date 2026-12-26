# Church Lower Thirds

Shows and hides the graphics of [Church Lower Thirds](https://github.com/CultoemOff/Church-Lower-Thirds-Releases), by Culto em Off. The names, the looks and the order of service are set up in Church Lower Thirds; this module only sends commands to it and shows its state.

Church Lower Thirds runs on the same computer as Companion, or on another computer of the same network: for that, turn on **Allow Companion from another computer on the network** in its settings (OBS and shortcuts page), which shows the address, the port and the code to type here.

## Configuration

- **Host**: `127.0.0.1` when Church Lower Thirds runs on this computer; otherwise the address its settings page shows.
- **Port**: the port of Church Lower Thirds. It is `8795` unless that port was taken when the program started (the address of the settings page shows it).
- **Token**: only for another computer, the code its settings page shows. Leave it empty on the same computer.

## Actions

- **Element: show / hide**: name, corner badge, bottom bar, offerings, schedule, social networks, comment, countdown, raffle card, logo
- **Name: show / hide one of the list**, or the next / previous one
- **Social networks: show / hide one**, or all of them in turn
- **Pin**: keep an element on screen after the time ends
- **Take everything off air**
- **Order of service**: next, previous, start over, go to a step
- **Raffle**: draw, new raffle
- **Service profile: change to**

## Feedbacks

- Element is on air
- Element is pinned
- This name is on air
- Profile is the one in use
- Order of service is at this step

The buttons follow what happens in the program at once: a name shown from the dock, an element that left when its time ended, another profile.

## Variables

- `profile`, `name_on_air`
- `rundown_step`, `rundown_current`, `rundown_next`
- `raffle_winners`
- `lower_on_air`, `top_on_air`, `ticker_on_air`, `card_on_air`, `agenda_on_air`, `social_on_air`, `comment_on_air`, `countdown_on_air`, `raffle_on_air`, `bug_on_air`

## Presets

Ready-made buttons for every element, each name of the list, the order of service (the "next" button shows what comes next), the raffle and each profile.
