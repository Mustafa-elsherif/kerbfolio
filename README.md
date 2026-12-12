<img src="docs/visuals/logo.svg" width="290" alt="Kerbfolio">

# Kerbfolio

[Explore the live study](https://mustafa-elsherif.github.io/kerbfolio/) · [Download releases](https://github.com/Mustafa-elsherif/kerbfolio/releases)

**How often was a recorded injury serious or fatal?** Explore British road casualty data by road user, age band, urban or rural setting, lighting and posted speed limit.

![Kerbfolio comparing six limits for a car occupant in an urban daylight scenario](assets/1440.png)

[Mobile view](assets/390.png) · [Model and audit data](web/model.json) · [Training pipeline](train.py)

## Read the denominator first

Each row describes a casualty in a police-recorded injury collision. KSI combines killed and seriously injured (codes 1 and 2). Slight injury is code 3. The study has no uninjured travelers or distance traveled. It cannot estimate crash incidence, individual safety or the effect of changing a speed limit. Never use it for triage.

<img src="docs/visuals/workflow.svg" width="480" alt="Choose a road user, set a limit, inspect training support, compare scores and check the held-out errors.">

Select a speed row to see the number of matching **training** casualties. A dagger flags fewer than 50 matches, a display convention with no statistical guarantee. Even zero-support combinations have tree predictions. The annual counts below the profile cover all eligible casualties.

## A test across years

The earlier [CET341 study](docs/MODEL_CARD.md) used a random stratified split. Casualties sharing a collision could cross partitions. Kerbfolio keeps years separate and checks that collision IDs never cross boundaries. The original results use a different feature set and split.

| Partition | Raw | Excluded | Included | KSI |
|---|---:|---:|---:|---:|
| 2023 fit |132,977|4,825|128,152|27,056|
| 2024 selection |128,272|4,509|123,763|27,045|
| 2025 evaluation |127,883|4,560|123,323|28,676|

The six files match the original [SHA-256 manifest](data/raw/MANIFEST.json). There were no duplicate casualty keys or invalid severity labels. A many-to-one join adds road conditions. Complete cases exclude unknown user types, age outside 0–110, unknown lighting, unallocated area or unsupported limit. Exclusions can bias estimates. The residual user group includes heterogeneous modes and code 23 whose meaning changes across specifications. Age is sensitive. Sex, deprivation, coordinates, collision outcomes and counts, response details and severity derivatives are excluded from predictors.

<img src="docs/visuals/architecture.svg" width="480" alt="DfT files pass through a chronological Python experiment and a fitted scikit-learn pipeline to a static score table served by GitHub Pages.">

One-hot encoding fits on 2023 only. We compared four classifiers against a constant training prevalence with a majority decision. To account for imbalance we maximized validation macro F1 across cutoffs 0.10 through 0.50 by 0.01, using Brier loss to break model ties. All fits use CPU scikit-learn. The small categorical space makes exhaustive export practical. No neural network or prediction service is needed.

| 2024 validation | Macro F1 | ROC AUC | Brier ↓ |
|---|---:|---:|---:|
| Majority |0.439|0.500|0.171|
| Logistic |0.601|0.663|0.160|
| Decision tree |0.601|0.665|0.159|
| Random forest |0.604|0.668|0.159|
| Histogram boosting |0.605|0.669|0.159|

### What the model missed

The small validation lead does not establish a reliable difference between ensembles. The selected 80-iteration booster at cutoff **0.27** achieved 0.608 macro F1, 0.609 balanced accuracy, 0.670 ROC AUC, 0.391 average precision and 0.166 Brier loss on 2025.

| Recorded | Predicted slight | Predicted KSI | Precision | Recall |
|---|---:|---:|---:|---:|
| Slight |76,909|17,738|81.8%|81.3%|
| KSI |17,063|11,613|39.6%|40.5%|

Calibration shifted. Among 44,455 cases scored from 10% to below 20%, the mean score was 14.8% and the observed rate was 16.7%. Permuting road user once reduced test AUC by 0.128, versus 0.029 for age band. This measures predictive dependence. Reporting practices and correlated inputs limit interpretation.

## Reproduce

Node 24 and npm run the site. Use `npm ci --ignore-scripts`, then `npm run check`, `npm test`, `npm run build` and `npm run serve`. Open http://127.0.0.1:4173/. For `npm run browser` use installed Edge on Windows or install Chromium with `npx playwright install --with-deps chromium`. CI runs the same browser checks and publishes only `dist/` to GitHub Pages. The browser requests static files and sends no form data.

For a new fit, activate a clean Python 3.12 environment and run

```sh
python -m pip install -r requirements.txt
python train.py
python -m pytest -q
```

Training downloads missing files and checks digests before use. The export is the fitted pipeline evaluated over the full Cartesian product. The trainer verifies lookup against direct predictions on every test row. The browser uses the same axis order, with speed changing fastest. JavaScript tests enumerate every entry. Test coverage of the original study depends on optional vehicle data and generated Parquet files.

## Provenance and research record

[Department for Transport road safety open data](https://www.gov.uk/government/statistical-data-sets/road-safety-open-data), STATS19, Great Britain, 2023–25. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Crown copyright. Severity is unadjusted. Police recording changes, underreporting and missing circumstances limit comparisons.

The original [cleaning log](outputs/tables/cleaning_log.csv), [data dictionary](docs/DATASET_DICTIONARY.md), [research notebooks](notebooks/), [academic reports](reports/), [slides](presentation/), [Python library](src/road_safety/) and [recorded model](models/) preserve the three-table study. Historical interface descriptions refer to that submission. Its pipeline uses a separate environment with `requirements-study.txt`, `scripts/download_data.py` and `scripts/run_pipeline.py`. Never deserialize untrusted joblib files. The web application uses only the new JSON export.

[MIT code license](LICENSE) · Maintained by [Mustafa ElSherif](https://github.com/Mustafa-elsherif).
