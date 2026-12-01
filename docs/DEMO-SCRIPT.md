# Wasal filming script

## Set up the take

- Use the **Ramses → Nasr City → Tagamoa → GUC** direction for the reservation demonstration. Pick a verified pickup and walking stretch where the driver can begin behind the pickup on the same shape. Use GUC → El Salam or the Giza → Dokki → Tahrir → Ramses corridor for secondary map shots when those data are available.
- Phone A signs in as the provisioned rider. Phone B signs in as the provisioned driver assigned to the direction, with the team’s demo plate and five initial seats. Keep the displayed demo operator account ID in the crew’s private notes.
- Start `npm run simulate` before recording the map. Confirm six SIM markers, one real driver marker after starting a shift, and verified stop labels. Use an account with reset permission to restore the seed state between takes.
- On A, allow location and notifications. On B, allow precise and background location. Verify the pickup alert separately with A in the background before recording it. Have a rider with two passengers ready to reserve two seats.

## Six-minute cut

| Time | Picture and narration |
| --- | --- |
| 0:00–0:30 | Show the uncertainty at a real authorised pickup. Ask where to wait, when the microbus will arrive, and whether it has space. |
| 0:30–1:30 | Show the Arabic map on A, the line code, the verified pickup, live seats, and the ETA range. On B start the real shift. Show the real marker move on A and point out the separate SIM labels. |
| 1:30–3:30 | Show the actual imported or verified route data and the PostGIS direction, tolerance, and freshness tests. Search the forward direction, then the reverse direction, and show that the same real vehicle is ineligible for the reverse. Explain GPS snapping, ETA range, and simulator replay. |
| 3:30–4:30 | Request seats on A. Show B receiving the request, show the controls disabled during movement, then stop safely and accept. Cut to the pickup, ETA, and plate on A. Show the one-time alert from a verified screen-locked take, then boarding and seat release on arrival. |
| 4:30–5:30 | Explain the sponsored-card and Wasal Plus concepts as future features if they remain unbuilt. If a P1 implementation passes acceptance before filming, use footage of that feature here. |
| 5:30–6:00 | Close with the intended rider benefits. Show measured pilot wait time and ETA error only if the team collected them. |

## Verify before filming

1. Walk B along the correct direction while another teammate handles and films B. Record move-to-map latency on A and stop actions when motion exceeds 2 m/s.
2. Run forward and reverse searches. Request two seats, accept while stopped, and check that A shows the plate and B shows three free seats. Cancel a separate accepted trip and confirm seat restoration.
3. For the alert, start A’s pickup monitor while the ETA upper bound is above four minutes, lock A, and move B toward the pickup. Record one notification when the upper bound reaches four minutes. Repeat with A in the foreground to capture the banner.
4. Keep B screen-off for ten minutes and verify that fresh positions continue. Check driver shift end, zero seats, request expiry, denial of a second accept in the concurrency test, offline reconnect, and demo reset. Run the core flow in Arabic and English.
5. Use the SRS §8 checklist as the sign-off record. Film the third-phone share link and SOS only after those P1 features are implemented and verified.
