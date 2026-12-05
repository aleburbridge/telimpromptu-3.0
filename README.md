# Telimpromptu

<img src="./screenshots/screenshot.png" alt="homepage">
<img src="./screenshots/teleprompter.png" alt="teleprompter">


Telimpromptu is a free online game where players create and present whacky mad-libs style news broadcasts. Games can currently support 3-8 players, and can be played either online or in-person.

## Testing
run the app with npm run start:test
this will show a special testing button on the homepage

## Script review

Open `/script-review` or choose **Review scripts** on the home page with Teleprompter selected.
Select a gold sample response to see its prompt. **Unlock editing** accepts the script editor key.
Once unlocked, select white dialogue or a segment name to edit it in place.
Script lines, their speakers, segment names, and prompt hints are saved for future broadcasts. Sample answers, headlines, and cast names are saved for reviews of the selected topic. Players supply those values in a live game.

Run these commands from the repository root to test locally.

```sh
npm --prefix functions run build
firebase emulators:start --only functions,firestore --config firebase.hosting.json --project demo-script-review
```

Start the frontend in a second terminal.

```sh
REACT_APP_SCRIPT_REVIEW_URL=http://localhost:5001/demo-script-review/us-central1/getScriptReview npm --prefix frontend start
```

For local editing, set `SCRIPT_REVIEW_EDITOR_KEY` in the Functions emulator's `functions/.secret.local` file.

For a production release, set a randomly generated editor key with `firebase functions:secrets:set SCRIPT_REVIEW_EDITOR_KEY --config firebase.hosting.json`. Deploy the Firestore rules first to protect the script collections before the edit endpoint starts writing to them.

```sh
firebase deploy --only firestore:rules --config firebase.hosting.json
firebase deploy --only functions:getScriptReview,functions:updateScriptReview,functions:onTopicAssigned --config firebase.hosting.json
```

## Comic catalog

Open **Comic catalog** from `/dev-preview` or visit `/dev-preview/comics`. Enter the same editor key used on `/script-review` to view the provided panels. Select a thumbnail to view it full size. Confirming a deletion removes that panel from future Funnies games. Games that already assigned the panel and saved results can still display it.

The catalog and script review share `SCRIPT_REVIEW_EDITOR_KEY` in Firebase Secret Manager. For a new environment, set the key as described above and deploy the Firestore rules before the management function. After changing the key, redeploy both `updateScriptReview` and `manageFunniesCatalog`.

```sh
firebase deploy --only firestore:rules --config firebase.hosting.json
firebase deploy --only functions:manageFunniesCatalog --config firebase.hosting.json
```

For local gallery testing with the Functions and Firestore emulators, set `SCRIPT_REVIEW_EDITOR_KEY` in `functions/.secret.local` and point `REACT_APP_FUNNIES_CATALOG_URL` at the emulator's `manageFunniesCatalog` URL when starting the frontend.

## How to Play


Go to https://telimpromptu.web.app/ to play 


## Contributing

Pull requests are welcome. 

## License

[MIT](https://choosealicense.com/licenses/mit/)
