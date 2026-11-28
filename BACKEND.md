# KathAI voice backend

The counter can send a recorded utterance to Sarvam Saaras, send the transcript to Gemini Flash-Lite, then send the confirmation text to Sarvam Bulbul. Gemini returns a proposed action. KathAI code owns prices, bill totals, balance changes, stock changes, and the shopkeeper's confirmation.

## Run locally

Use Node.js 22 or newer. Open PowerShell in the project folder.

~~~powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
node server.js
~~~

Set GEMINI_API_KEY and SARVAM_API_KEY in .env.local and restart the server. Use a [Google AI Studio API key](https://ai.google.dev/gemini-api/docs/api-key) and a [Sarvam API key](https://docs.sarvam.ai/api-reference/authentication). Use the same server for the counter at http://127.0.0.1:5173/counter.html and the API calls below.

## API calls

All three routes use POST. Errors are JSON with an error.code and error.message. A deployed request also needs the private bearer token in the Authorization header.

| Route | Request | Response |
| --- | --- | --- |
| /api/voice/transcribe | Raw recording body with its audio MIME type. Optional languageCode query parameter, default unknown. | JSON with transcript and languageCode |
| /api/voice/interpret | JSON with text and optional items and customers arrays | The proposed intent, customer candidate IDs or unknown name, item IDs and quantities, stated amount, payment_type, confidence, and intent-specific fields |
| /api/voice/speak | JSON with text and optional languageCode, default hi-IN | Binary WAV |

### Try the three stages

Record a short test utterance into utterance.webm, then run this command. The audio upload limit is 2 MiB. Use clips shorter than 30 seconds for Sarvam's REST endpoint.

~~~powershell
curl.exe -sS -H "Content-Type: audio/webm" --data-binary "@utterance.webm" http://127.0.0.1:5173/api/voice/transcribe
~~~

Use the transcript or type a command to test Gemini independently.

~~~powershell
$body = @{
  text = 'Sharma ji, do kilo atta, ek Fortune, udhaar'
  items = @(
    @{ id = 'atta'; name = 'Atta 1kg'; unit = 'kg'; aliases = @('atta', 'aata') }
    @{ id = 'fortune'; name = 'Fortune Oil 1L'; unit = 'pc'; aliases = @('fortune', 'tel') }
  )
  customers = @(
    @{ id = 'c2'; name = 'Rakesh Sharma'; area = 'Gali 4'; aliases = @('Sharma ji') }
    @{ id = 'c3'; name = 'Suresh Sharma'; area = 'Station Road'; aliases = @('Sharma ji') }
  )
} | ConvertTo-Json -Depth 6

Invoke-RestMethod http://127.0.0.1:5173/api/voice/interpret -Method Post -ContentType application/json -Body $body
~~~

The example should propose a sale with both Sharma customer IDs, two kilos of atta, one Fortune, and udhaar. Ask the shopkeeper which khata to use, look up the prices, and build the confirmation with KathAI code. An incomplete item or an unknown intent returns a confidence below 0.6. The score estimates interpretation confidence and does not measure audio quality.

~~~powershell
$body = @{ text = 'दो किलो आटा और एक फ़ॉर्च्यून। कुल 255 रुपये उधार। सही है?'; languageCode = 'hi-IN' } | ConvertTo-Json
Invoke-WebRequest http://127.0.0.1:5173/api/voice/speak -Method Post -ContentType application/json -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) -OutFile reply.wav
~~~

## Connect the counter

1. In capture() in assets/js/counter.js, send the recorded clip after the mic stops. Use the current browser recognizer for interim text until you add a streaming speech endpoint.
2. In handle() in the same file, call interpret with the final transcript and the current catalog and customer aliases. Send item ID, name, unit, optional pack, and aliases. Send customer ID, name, area, and aliases. The endpoint forwards those fields and the utterance to Gemini. Use the existing disambiguation and confirmation flow to resolve missing details. Using the prices in the sample catalog, the total for the example is ₹255.
3. In say(), request and play the WAV for the confirmation text the app constructs.
4. For shared data, add an authenticated Supabase write from the confirmation path in confirmAndSave(). Commit the ledger entry and stock changes together in Postgres, with an idempotency key for retries. Link the entry to its recording in private Supabase Storage. Switch the dashboards to the same shop-scoped data source when that path is ready.

The voice API currently returns proposals and speech. The existing counter still uses its browser voice flow and browser storage. WhatsApp, UPI links, and collection calls are already simulated in the counter. Real telephony can use Bolna or Sarvam Voice Agents as a separate integration after the counter flow is working. Wispr Flow is another transcription option for approved teams.

## Vercel

The three Vercel functions live in api/voice. Set GEMINI_API_KEY, SARVAM_API_KEY, and KATHAI_API_TOKEN as server environment variables before testing a preview. Send Authorization: Bearer <token> from your development client. Use shop authentication for browser access before enabling the integration on the hosted counter.

Vercel builds the existing pages and assets into dist using backend/publish-static.js. The API and server files stay outside the static output.

Provider references

- [Sarvam transcription](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/generate-content/structured-output)
- [Sarvam speech synthesis](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- [Wispr Flow access](https://api-docs.wisprflow.ai/quickstart)
