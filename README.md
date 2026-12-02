# SchemeAudit

React/Vite dashboard for MPLADS fund monitoring. Styling uses Calibri, peach accents, and a text-only SchemeAudit wordmark. The interface supports light and dark themes and uses GSAP for page entrance motion.

## Run locally

```sh
npm install
npm run dev
```

Set the backend origin in `.env`:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Restart Vite after editing `.env`.

## Backend routes

- Sign-in asks for email and password. Since the backend does not define an authentication route, this is a frontend session gate; the password is not stored or sent. API requests send the configured fixed `X-API-Key` header.
- `GET /health` checks service availability.
- `GET /api/models` lists available anomaly models.
- `POST /api/analyze` accepts a raw CSV under multipart field `file`. The backend applies its saved scaler/encoder pipeline and returns every row with an `Anomaly`/`Non-anomaly` label, per-model flags, and scores.
- `POST /api/compare` and `POST /api/predict/{model}` accept a multipart CSV upload under the `file` field and are exposed in `src/api.js` for anomaly workflows.

The dashboard's **Analyze with models** action calls `POST /api/analyze`. Raw uploads must include the backend's 18 numeric feature fields and `state`, `project_category`, and `procurement_method`. Train or retrain the backend from a raw CSV first so it has `models/preprocessor.joblib` and matching model artifacts. The supplied 65-feature preprocessed sample is not a raw input file. Results include every row, a consensus anomaly/non-anomaly label (two or more model flags), and the flag from each model.

### Model-based field explanations

The backend now estimates which raw input fields raise each flagged model's anomaly score. It does this by replacing one field at a time with a reference profile (numeric medians and most common categories from training), rescoring the row, and returning the largest positive score changes as `records[].explanations`. These are one-field counterfactual estimates, not causal findings. The project detail panel displays them in Plain language and Engineer English. Older API servers keep using the dashboard's visible data-pattern checks until the updated backend is running.

To prepare and start the included API from the project root:

```sh
cd backend
python -m pip install -r requirements.txt
copy .env.example .env
python train.py --data ../path/to/raw_mplads.csv
uvicorn app.main:app --reload --port 8000
```

Training creates `models/reference_vector.npy` with the other model artifacts. Restart the API after training so it loads the new reference profile.

The pasted backend does not provide fund release history, so the dashboard does not request a trend endpoint by default (avoiding a 404). If you add one, set `VITE_API_TREND_PATH` to its path. Its response can be an array or an object with `data`, `trend`, or `series` array; each point should include a month/label/period and amount. Configure backend CORS to allow the local Vite origin.

The API key entry is a session-level frontend gate; the backend validates the key only on protected API requests. Project rows and summary cards remain sample dashboard content until their API schema is connected.

