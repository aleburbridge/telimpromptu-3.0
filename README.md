# Telimpromptu

<img src="./screenshots/screenshot.png" alt="homepage">
<img src="./screenshots/teleprompter.png" alt="teleprompter">


Telimpromptu is a free online game where players create and present whacky mad-libs style news broadcasts. Games can currently support 3-8 players, and can be played either online or in-person.

## Testing
run the app with npm run start:test
this will show a special testing button on the homepage

## Script review

Open `/script-review` or choose **Review scripts** on the home page with Teleprompter selected.
The page uses the read-only `getScriptReview` Firebase function.

Run these commands from the repository root to test locally.

```sh
npm --prefix functions run build
firebase emulators:start --only functions --config firebase.hosting.json --project demo-script-review
```

Start the frontend in a second terminal.

```sh
REACT_APP_SCRIPT_REVIEW_URL=http://localhost:5001/demo-script-review/us-central1/getScriptReview npm --prefix frontend start
```

Deploy the review endpoint with `firebase deploy --only functions:getScriptReview --config firebase.hosting.json`.

## How to Play


Go to https://telimpromptu.web.app/ to play 


## Contributing

Pull requests are welcome. 

## License

[MIT](https://choosealicense.com/licenses/mit/)
