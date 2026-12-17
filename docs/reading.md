# Reading guide and project status

## Choosing the mobile client

We need to demonstrate where the data go and repeat the exact same submission through both routes. [ODK Collect](https://docs.getodk.org/collect-intro/) gives us an existing Android client, offline form filling, review before submission and a documented server protocol. We configure it for kidney records. The project maintains the two forms and the receiver, with no changes to the app binary.

The distinction matters for the paper. This is **replay of a public dataset through an existing mobile app**. The source records came from UCI. The results say nothing about the behavior of people using a kidney-care app.

| Candidate | Useful property | Decision |
|---|---|---|
| ODK Collect | We can configure the form, supply all 400 examples and operate the receiver. | Selected and tested on Android. |
| [Kidney Guard](https://play.google.com/store/apps/details?id=com.lucpham.kidneyguard) | Kidney-specific logging and CSV or JSON export. | A useful interface reference. We did not verify a way to select our own submission server or reproduce the UCI schema. |
| FiApp and eKidneyCare | Published examples of kidney-related mobile workflows. | Use as literature context. We have no need to access their participant data or clinical systems. |

## Scientific reading list

Use the linked papers to check the original methods before citing a finding. These are starting points for the related-work section. None supplies the local benchmark measurements.

| Research topic | Study | Relevance and limit |
|---|---|---|
| Kidney app design | [Patient and nephrologist evaluations of CKD apps](https://doi.org/10.2215/CJN.10370818), 2019 | Compare how users assess app quality with what our service measurements can tell us. |
| Kidney app workflow | [Ong et al., eKidneyCare randomized trial](https://doi.org/10.2215/CJN.15020920), 2021 | Medication reconciliation shows why record quality can matter. Our panel check cannot measure medication safety. |
| Kidney app workflow | [Rocco et al., FiApp pilot](https://doi.org/10.1016/j.xkme.2023.100703), 2023 | Distinguish repeated fluid logging in dialysis from our replay of independent records. |
| Feature reduction | [Misir et al., reduced CKD feature set](https://pmc.ncbi.nlm.nih.gov/articles/PMC5497482/), 2017 | Feature selection for classification addresses a different question. Here missing entries are retained and measured. |
| Data capture | [Mobile data collection in the Malakit study](https://formative.jmir.org/2022/6/e29856/), 2022 | A concrete research use of ODK Collect outside nephrology. Its infrastructure and security settings differ from this demo. |
| Residual exposure | [Informative missingness in electronic health records](https://doi.org/10.1186/s41512-020-00077-0), 2020 | Explain why flags can themselves convey sensitive information. We do not estimate disclosure risk. |
| System design | [Availability and performance of an edge, fog and cloud e-health system](https://doi.org/10.1186/s13677-018-0118-3), 2018 | Use the placement analysis to motivate process boundaries. Our host does not reproduce geographically separated networks. |
| Network evaluation | [Evaluation of e-health service performance with 5G, fog and cloud](https://doi.org/10.3390/s23115006), 2023 | Compare assumptions about network delays and topology. Local HTTP timings do not represent 5G. |
| Field overview | [Cloud, edge and device collaboration for chronic disease management](https://pubmed.ncbi.nlm.nih.gov/43076195/), 2026 | Use this scoping review to position the prototype among different chronic disease applications. |

## Project checklist

| Area | Evidence now | Remaining work for a full submission |
|---|---|---|
| Working prototype | Two ODK forms, local edge and cloud processes, [Android screenshots](mobile.md#verified-android-result) and [automated tests](../test/lab.test.mjs) | Reproduce with the team's chosen setup and record software versions. |
| Experiments | [Protocol](research.md), [raw timings](pilot/requests.csv) and [trial results](pilot/summary.json) | Decide whether to add a phone-side minimization control and a real network. Report the single-host limitation either way. |
| Technical guide | [Setup and troubleshooting](mobile.md), [architecture](../README.md#how-it-works) and [data notes](../data/README.md) | Document changes if the final deployment differs. |
| English research paper | Question, methods, literature leads, diagram, preliminary results and limitations | Write the complete paper, including a 150–250 word abstract, 4–6 keywords, related work, questions, methods, setup, results, discussion, conclusion and consistent citations. |
| Demonstration video | Screenshots and working commands | Record installation, mobile steps, both submissions, experiment and interpretation. Keep project tokens out of the video. |

The first experiment has no predictive component. If the team adds one, include a separate evaluation of accuracy, error patterns and explainability.
