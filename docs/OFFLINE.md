# King Oil on one computer

1. Extract the whole offline folder. Install [Node.js 24 LTS](https://nodejs.org/) before going offline. No package manager or internet connection is needed during play.
2. On Windows double-click **Start King Oil.cmd**. On macOS or Linux open a terminal in this folder and run `node play.mjs`.
3. Leave the window open and visit [your local table](http://127.0.0.1:3074/) in a browser on this computer. Choose **Pass & play** for two to four people in Classic or up to twelve with an expanded setup or **Play solo** for computer opponents.
4. Pass the device when a new name appears. Each player taps **I'm ready** to reveal their controls. Keep your browser profile and use the same address to resume. Use **Save & leave** at a handoff or **Back to home** in Settings. Press Ctrl+C to stop the local server.

The server listens only on this computer. Internet multiplayer, online identities and cloud saves are separate. Use the public site for network games. Installing the public site adds a launcher and cached rules. It does not install the local server.

The local server stores the hidden deck, disc settings and game state in `.king-oil/shared-table.sqlite` under your home directory. The active game credential is stored in your browser. Clearing site data, using a private window or replacing the saved game can prevent recovery. Inactive games expire after seven days. Handoffs protect against accidental glances among people who trust one another. Anyone using that browser profile can take the next seat.
