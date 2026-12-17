# Kidney Edge Lab

**Can a research cloud check which kidney measurements are missing without receiving their values?** This G4 prototype uses [ODK Collect](https://docs.getodk.org/collect-intro/), an existing Android data collection app, to replay records from the [UCI Chronic Kidney Disease dataset](https://doi.org/10.24432/C5G020).

A team member picks a public row on Android and submits it through either route. The cloud reports which of six measurements are present. The app is a general-purpose form client configured for this project. UCI collected the original data independently.

[Android setup](docs/mobile.md) · [Experiment design](docs/research.md) · [Evidence and sources](docs/reading.md) · [Data provenance](data/README.md)

## First experiment

| Route | What the cloud gets | Body bytes per 400 records | Median latency across four runs |
|---|---|---:|---:|
| Direct cloud | 24 fields, including nulls | 116,729 | 0.65–0.97 ms |
| Edge filter | 6 yes/no flags, no measurement values | 25,504 | 2.16–2.56 ms |

The cloud returned the correct list of missing measurements for **every record in each round**. The edge reduced cloud-bound JSON by **78.2%**. The extra hop took longer in every local round. The values above are ranges of trial medians, measured between the replay client and its response on a single computer. They exclude the Android upload and network headers.

[Open the interactive report after downloading](docs/pilot/report.html) · [View the report image](docs/pilot/preview.png) · [Inspect each trial](docs/pilot/summary.json) · [Inspect all 3,200 requests](docs/pilot/requests.csv)

## Run locally

Install Node.js 22.14 or newer and npm. From a terminal, run

```sh
git clone https://github.com/Oymane/kidney-edge-lab.git
cd kidney-edge-lab
npm ci
npm test
npm run audit-data
npm run benchmark -- 4
```

Open the printed `results/<timestamp>/report.html` file in any browser. Change the round selector to inspect each pair of trials. Benchmarking needs no phone or cloud account. For the Android demo, run `npm start` and follow the [ODK guide](docs/mobile.md). Use `npm.cmd` on Windows if PowerShell blocks npm scripts.

## How it works

**Figure 1. Mobile submission and controlled replay**

```mermaid
flowchart LR
  U["UCI CKD · 400 rows"] -->|"Label removed"| A["ODK Collect on Android"]
  A -->|"OpenRosa over ADB"| B["Local form connector"]
  B -->|"24 fields"| C["Cloud process"]
  B -->|"24 fields"| E["Edge process"]
  E -->|"6 presence flags"| C
  U -->|"Label removed"| R["Benchmark client"]
  R -.->|"Direct"| C
  R -.->|"Via edge"| E
  C --> D["Missing fields and byte count"]
```

The connector validates the form against the public example and removes ODK metadata. The edge shares only the presence of urine specific gravity, urine albumin, blood urea, serum creatinine, sodium and potassium. The cloud uses the same completeness rule on both routes. Three of the Android screens are shown below.

<p>
  <img src="docs/forms.png" width="30%" alt="ODK Collect with the two kidney forms">
  <img src="docs/edge-review.png" width="30%" alt="Record 1 with sodium and potassium missing">
  <img src="docs/edge-sent.png" width="30%" alt="ODK Collect confirmation after edge filtering">
</p>

## Scope

This is a local research prototype for public examples only. A missing field describes a dataset cell. The app does not diagnose CKD. The services run as separate local processes over loopback HTTP. The form connector, phone and edge can see the full example. The six flags still reveal a pattern of missingness.

The [research plan](docs/research.md) describes limitations, including the full-record baseline. The [project checklist](docs/reading.md#project-checklist) distinguishes tested work from the remaining coursework.

Data adapted from L. Rubini, P. Soundarapandian and P. Eswaran (2015), [Chronic Kidney Disease](https://doi.org/10.24432/C5G020), UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [changes and checksum](data/README.md).
