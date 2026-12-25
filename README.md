# Kidney Edge Lab

**How much of a kidney record does a cloud service need?** G4 compares a direct HTTPS upload with an edge filter for two tasks. The Android demo uses [ODK Collect](https://docs.getodk.org/collect-intro/) to replay licensed UCI examples. The original dataset came from UCI independently of the app.

[Team progress report](submission/G4-Research-Questions-and-Progress.pdf) · [LaTeX sources](submission/latex/) · [Research paper](submission/Research-paper.pdf) · [Technical guide](submission/Technical-guide.pdf) · [Video demonstration](submission/Demonstration.mp4) · [Offline explorer](submission/Explorer.html) · [Narration transcript](submission/Transcript.md)

Download the HTML and open it locally to explore both tasks, two loads and four rounds. The MP4 contains real Android screen recordings with a synthesized English narration and selected output from the experiment.

## Findings

| Task | What reaches the cloud via edge | Direct → edge, body bytes per 400 calls | Reduction | Serial median latency |
|---|---|---:|---:|---:|
| Missing measurements | 6 yes/no flags | 116,729 → 25,504 | 78.2% | 1.32 → 2.53 ms |
| CKD label classification | 6 values or nulls | 116,850 → 26,000 | 77.7% | 1.27 → 2.50 ms |

The missing-field check agreed on every example. For classification, XGBoost matched 394 of 400 recorded labels with 24 predictors and 391 with six. Missed positive labels increased from three to nine. The full logistic baseline matched 399 labels. These figures come from held-out predictions across five folds. The models have no clinical validation.

**Scope of the savings.** The cloud received less information. The edge saw the full example first. Including both JSON hops, the filtered AI path carried 142,850 request-body bytes per trial. The two containers ran on the same Docker Desktop host. Their timings exclude form entry, Android upload and HTTP headers.

## Team review

| Assignment | Evidence |
|---|---|
| Hamza Barchan · training and error review | [What changed on the same records](ml/README.md) and [GPU and CPU repeats](evidence/ml-review.json). Both reduced classifiers missed the same nine positives. |
| Abdelalime Lahbib · edge and access | [Live Compose checks](evidence/service-review.txt) cover credentials, read-only mounts, connector receipts and recovery. [Limits and checks](docs/research.md#access-and-storage-review). |
| Aymane Boughaleb · deployment and evaluation | [Main audit](tools/audit.py) verifies the published table. [VM evidence](evidence/local-vm-2026-12-18/README.md) covers both placements. |
| Soulaymane Essate · Android and cloud | [Emulator review](docs/mobile.md#android-and-cloud-review) and 160 served scores. The new connector replay runs independently of Android. |

The [combined report](submission/G4-Research-Questions-and-Progress.pdf) covers the Android review on page 6, model errors on page 7 and deployment checks on page 8. The original Android report remains available separately. The baseline for this review was revision `69efe72`. Original timings predate the additional schema checks.

## Reports

The [research paper](submission/Research-paper.pdf) uses the standard LaTeX article format. Its results include the Android submission receipts, with individual screenshots for both workflows in Appendix A. The [source folder](submission/latex/) includes the paper, progress report, guide, shared figures and BibTeX bibliography. The original [Word progress report](submission/G4-Research-Questions-and-Progress.docx) remains available.

From the repository root, use `python tools/pdf_layout.py --zip` with pdfLaTeX and BibTeX installed. This builds all three PDFs in `submission/` and a self-contained Overleaf archive in `results/Kidney-Edge-Lab-LaTeX.zip`. For editing and standalone compilation, see the [LaTeX instructions](submission/latex/README.md).

## Azure and local VM comparison

The [five-configuration study](evidence/azure-vm-2026-12-25/README.md) compares two monitored Azure passes with the four local deployments. It covers 128,000 timed requests, whole-guest counters, Azure console screenshots, billing and cleanup. See Table 8 and Appendix B of the [paper](submission/Research-paper.pdf).

The [Azure experiment](evidence/azure-2026-12-25/report.md) measured 12,800 requests on two VMs in Switzerland North. The client shared the edge VM. Download the [offline Azure demonstration](evidence/azure-2026-12-25/Azure-demo.html), compare [local and Azure measurements](evidence/azure-2026-12-25/two-vm-comparison.csv), or follow the [deployment guide](deploy/azure/README.md) to reproduce the run.

The [one- and two-VM experiment](evidence/local-vm-2026-12-18/README.md) compares native Node.js and Docker on Debian guests. It measures CPU time, RAM, disk I/O and network traffic across 102,400 timed requests. The [reproduction guide](deploy/vm/README.md) explains the local KVM setup. These runs are separate from the Docker Desktop results above.

## Reproduce on Windows

Use Node.js 22.14 or newer, npm, OpenSSL 3 on PATH and Docker Desktop in Linux container mode. In PowerShell run

```powershell
git clone https://github.com/Oymane/kidney-edge-lab.git
cd kidney-edge-lab
npm.cmd ci
npm.cmd test
npm.cmd run audit-data
npm.cmd run lab:up
npm.cmd run lab:check
npm.cmd run lab:review
npm.cmd run lab:run -- 4
npm.cmd run lab:stats
```

The benchmark writes a new JSON summary and per-request CSV under `results/docker-<time>/`. Run it without competing mobile submissions. [The original benchmark](evidence/docker/summary.json) contains 32 trials. Use `python tools/audit.py` to recompute the published results from [the request log](evidence/docker/requests.csv) and [held-out scores](evidence/oof.csv).

For the live [Android demonstration](docs/mobile.md), run `npm.cmd run lab:mobile`, then use a second terminal for `adb reverse tcp:8383 tcp:8383`. Enter the printed private URL in ODK Collect. Test record **1** with both completeness forms and **2** with both AI forms. When finished, stop the connector with Ctrl+C, remove the port mapping and run `npm.cmd run lab:down`.

<p>
<img src="docs/ai-review.png" width="30%" alt="Review inputs for example 2 in ODK Collect">
<img src="docs/ai-direct.png" width="30%" alt="Direct inference used 286 cloud bytes">
<img src="docs/ai-edge.png" width="30%" alt="Filtered inference used 63 cloud bytes">
</p>

## Architecture

```mermaid
flowchart LR
  U["UCI CKD · 400 rows"] -->|"Labels excluded"| A["ODK Collect"]
  A -->|"Form over local ADB"| B["Connector on host"]
  B --> R["JSON client"]
  U -->|"Scripted replay without labels"| R
  R -->|"Direct · 24 fields over TLS"| C["Cloud container · 9443"]
  R -->|"24 fields over TLS"| E["Edge container · 9444"]
  E -->|"6 flags or 6 values over TLS"| C
  C --> D["Missing keys or model score"]
```

The connector accepts matching public rows only. No row ID or class label travels in the JSON requests. The edge has credentials for the reduced cloud routes only. Tokens, project URLs and keys stay outside Git. Neither container image includes the dataset. The connector uses HTTP on the local ADB hop. Do not expose it to a network or add private health data.

## Training and evidence

- [Android and cloud review, 18 December 2026](docs/mobile.md#android-and-cloud-review) includes the four live submissions and 160 score comparisons. See page 6 of the [G4 progress report](submission/G4-Research-Questions-and-Progress-Soulaymane.docx) for Soulaymane Essate’s results.
- [Training](ml/train.py) now writes into `results/refit/` by default. [Repeat and compare it](ml/README.md#reproduce-the-comparison) without replacing the published files. It uses fold-specific medians, standardized logistic regression and CUDA XGBoost. It checks the training device and verifies SHAP additivity. See [model results](evidence/training.json), [GPU log](evidence/training.txt) and [instructions](submission/Technical-guide.pdf). A GPU is only needed to repeat CUDA training.
- [Docker checks](evidence/service-tests.txt) compare 160 deployed scores with Python and test access controls. [Android receipts](evidence/mobile.txt) document each submission. [Outage checks](evidence/outage.txt) verify an unavailable cloud returns 502 and that the reduced path recovers. Running `node tools/outage.mjs` intentionally interrupts this project's cloud service temporarily.
- [Research design](docs/research.md) · [Literature notes](docs/reading.md) · [Data provenance](data/README.md). The earlier `npm start` and `npm run benchmark` commands remain available for the local, two-form HTTP pilot. Use the `lab:` commands above for the final experiment.

Data adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) from L. Rubini, P. Soundarapandian and P. Eswaran (2015), [Chronic Kidney Disease](https://doi.org/10.24432/C5G020), UCI Machine Learning Repository. Changes include normalizing whitespace and nulls, withholding labels from requests, extracting subsets and deriving predictions.
