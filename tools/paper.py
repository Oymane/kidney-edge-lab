import csv
from pdf_layout import *
start("Research-paper.pdf","Research paper")
page("Mobile health   /   Systems study")
p("What should a kidney research app send to the cloud?",29,34,9,"Title",ink)
p("A paired evaluation of edge filtering for data completeness and retrospective classification",14,19,13,"Body",green)
p("Aymane Boughaleb, Hamza Barchan, Soulaymane Essate and Abdelalime Lahbib",10.5,13,5,"Bold",ink)
h("Abstract")
p("Mobile research systems often transmit complete records for tasks that need only a subset of the information. We evaluated how much an edge service could withhold while preserving two outcomes on 400 public chronic kidney disease records. An Android form client submitted existing examples through a local connector. Two Docker services supported direct transmission and edge filtering over HTTPS. A controlled replay measured 12,800 requests at two concurrency levels. For completeness checks, the edge replaced 24 fields with six availability flags. For retrospective classification, it forwarded six predefined values. We evaluated logistic regression and GPU-trained gradient boosting with paired five-fold validation. The flag route reduced cloud-bound JSON by 78.2% and preserved every missing-field result. The reduced classification route saved 77.7% of body bytes. Boosting accuracy fell from 98.50% to 97.75%, with nine missed positive labels instead of three. At one request in flight, median classification latency rose from 1.27 to 2.50 milliseconds. A separate 102,400-request VM comparison found higher memory use when services occupied two guests. Read-only containers limited writes, while host and emulator storage remained outside that protection. They do not establish clinical performance, protection against reidentification or the latency of a remote deployment.")
p("<b>Keywords</b>   Edge computing, mobile health, data minimization, chronic kidney disease, model explainability",10.4,14,8,"Body",muted)
h("1   Introduction")
p("A coordinator who needs to count missing measurements has little reason to receive every laboratory value. A statistical model may need those values, and its errors can change when they are removed. Treating both requests alike hides a practical choice about where data should be transformed.")
p("We contribute a working Android-to-cloud prototype, a controlled comparison across two workloads and an analysis of how changes in the payload affect model errors. We distinguish the bytes arriving at the cloud from the cost of sending a complete example to a trusted intermediary.")
call("The unit of analysis is a public dataset row. All outcomes concern data processing or recorded labels. No patient receives a recommendation.")
end()

page("Background and questions","Two tasks, two definitions of utility")
h("2   Related work")
p("Patient and nephrologist evaluations of kidney apps address the usefulness of mobile interfaces [1]. The eKidneyCare trial examined medication discrepancies [2], while a hemodialysis pilot examined fluid logging [3]. These outcomes motivate attention to how records move between a device and a service. None provides a measurement of the cost of our proposed filtering step.")
p("The Malakit study describes an ODK Collect implementation for field research [4]. We chose the same configurable Android client because it supports local forms and a documented submission interface. The app in our study replays the UCI export [5]. ODK did not collect the original observations.")
p("Earlier work on health systems evaluates how workload placement affects availability and performance [6, 7]. Our study measures a working implementation under two levels of concurrency. The controlled setting also limits the conclusions we can draw about network delay.")
p("Misir et al. used 158 complete kidney records to study feature reduction [8]. We retain incomplete rows and measure the data received by the cloud. Missingness can carry information in health records [9], so releasing the pattern of missing fields still requires a privacy assessment.")
p("Mobile security research distinguishes authentication from storage and transport protection [12]. An existing health data platform applies encryption both at rest and in transit [13]. These distinctions motivated separate checks for the connector, containers and local files.")
h("3   Problem statement and research questions")
p("<b>RQ1. Data minimization.</b> What can the edge withhold while preserving the missing-field result, and how does removing 18 predictors change which CKD labels the model misses?")
p("<b>RQ2. Protection.</b> What limits disclosure in transit and in storage? Which components can still read or retain a full example?")
p("<b>RQ3. Cost.</b> How does lower cloud exposure affect latency, throughput, CPU and memory? How do these costs vary with deployment on one or two local virtual machines?")
table([["Task","Direct cloud","Via edge","Criterion"],["Completeness","24 fields","6 booleans","Exact missing keys"],["Classification","24 fields","6 values or nulls","Out-of-fold errors"]],[120,105,130,145],25,10,4)
cap("Table 1. Success criteria. A value of zero is present. A null marks a missing source field.")
end()

page("Design and methodology","4   Architecture and data boundaries")
p("The connector offers four XForms to ODK Collect. Each form embeds label-free examples and asks the user to choose a public row. The receiver checks each field against that row and removes the form ID, instance metadata and row number. A separate replay client invokes the same JSON endpoints directly for controlled timing.")
diagram()
cap("Figure 1. Both phone paths pass through the local connector before routing. The timed replay starts at JSON submission. The direct path bypasses the edge. Each path returns its result to the caller.")
h("4.1   Workload definitions")
p("<b>Completeness.</b> The cloud lists missing urine specific gravity, urine albumin, blood urea, serum creatinine, sodium and potassium. It derives availability from raw fields in the direct arm and receives the six indicators in the edge arm. This is an illustrative data quality panel.")
p("<b>Classification.</b> The full model receives all 24 predictors. We fixed age, recorded blood pressure, hypertension, diabetes, urine albumin and urine specific gravity as the six reduced inputs before training. These mix history and test fields that can be represented in a form. They are neither an optimized feature set nor an established screening protocol.")
h("4.2   Threat model and safeguards")
p("We aim to limit unnecessary disclosure to the cloud and reject calls made with the wrong application role. The edge and cloud use separate containers, read-only filesystems, non-root users, restricted capabilities and loopback-only host ports. TLS protects the JSON connections. Per-route bearer tokens limit what each client can send. The edge lacks the credential to post a full record to the cloud.")
p("The phone retains the public form locally. Its short connection to the connector uses HTTP through Android Debug Bridge (ADB) reverse forwarding. The connector and edge can inspect the raw example. A compromised host, a copied project URL, linkable missingness or misuse of a valid client credential remains outside the protection offered here.")
call("The services process submissions in memory. The repository stores public source data, model parameters and experimental evidence. The cloud receives no class label or participant identifier.")
end()

page("Methods and reproducibility","5   Implementation and experimental setup")
h("5.1   Cohort and preprocessing")
p("The UCI Chronic Kidney Disease export [5] contains 250 positive and 150 negative labels. Only 158 rows contain every predictor. We retained all 400, trimmed whitespace and treated NaN as missing. Fixed binary encodings represent the nominal pairs. The graded urine fields are numeric codes. To limit leakage [14], each training fold supplied its own column medians. Logistic regression also used training-fold standardization.")
h("5.2   Model evaluation")
p("A shuffled, stratified five-fold split with seed 42 assigned 320 training rows and 80 validation rows to each fold. We used the same splits for both feature sets and models. We kept logistic regression as a baseline [15] with L2 regularization and C = 1. XGBoost [10] used 80 histogram trees, depth 3, learning rate 0.08 and an initial probability of 0.5. We fixed these settings before evaluation. Each fit reported CUDA device 0. No early stopping, external validation or threshold selection was performed.")
p("Each row contributed one held-out score per model. We pooled these scores for ROC AUC and applied a threshold of 0.5 for classification metrics. Tree SHAP contributions [11] were computed on held-out rows. Their sums with the bias term reproduced raw margins to within numerical tolerance.")
h("5.3   Test environment")
table([["Component","Observed configuration"],["Host","Windows x64 build 26200, Core i7-10750H, 12 logical CPUs"],["GPU","GeForce RTX 2060, 6 GiB, driver 581.29"],["Training","Python 3.12.11, XGBoost 3.0.5, scikit-learn 1.7.2"],["Runtime","Docker Engine 29.1.3, Compose 5.0.1 on Docker Desktop"],["Containers","Node 22.24.0, one CPU and 192 MiB limit per service"],["Clients","Node 22.14.0 and ODK Collect 2026.4.1 on Android API 36.1"]],[122,387],23,9.9,2)
cap("Table 2. GPU training ran on the host. Both deployed inference models run on the cloud container CPU.")
p("The first fold supplied the fixed demonstration models. We exported their numeric splits and leaves for JavaScript inference. All 160 held-out model scores matched the Python outputs with maximum absolute error below 0.000001. This check tests serving fidelity independently of classification accuracy.")
end()
page("Measurement protocol","5.4   What the experiment measures")
p("Four rounds crossed two tasks, two routes and two concurrency levels, yielding 32 trials. Each trial used 32 warm-up calls followed by 400 measured requests. Completeness traversed the full cohort once. Inference cycled through the 80 first-fold validation rows five times. Repetition generated load without increasing the number of independent observations.")
p("A stride of 137 permuted the row sequence with a 23-position shift per round. We rotated the order of the four routes and alternated which load ran first. One or eight client workers sent the next request after receiving the preceding reply. There was no artificial network delay. HTTP keep-alive was available on both paths.")
p("The cloud counted the uncompressed UTF-8 request body before parsing. The client measured elapsed time from JSON serialization to decoded response using a monotonic clock. It verified each answer against source nulls or a Python score. The timer excludes the Android upload, form download, user interaction and upstream preprocessing in the connector.")
h("5.5   Execution evidence")
shots(["docs/edge-review.png","docs/direct-sent.png","docs/edge-sent.png"],["1    Review record 1","2    Direct confirmation","3    Edge confirmation"],228)
cap("Figure 2. Initial ODK workflow on an emulator. The two confirmations show 291 and 65 cloud bytes for the same example. The Docker benchmark independently measured the JSON routes. The accompanying video covers the deployed AI workflow.")
p("The benchmark stopped on schema, score or counter disagreement. Negative tests exercised wrong credentials, added identifiers, label injection and invalid reduced payloads. The local service test also shut down its upstream and checked for an error without a full-record retry.")
end()

page("Measured results   /   Systems","6   Exposure and infrastructure cost")
p("Across 12,800 measured calls, the completeness result matched every source check. Served inference scores matched the corresponding held-out model outputs. This comparison tests serving fidelity. Table 4 evaluates label agreement. Each payload total below covers one 400-request trial.")
bars(["Full record","Six indicators","Full AI","Six AI inputs"],[116729,25504,116850,26000],lambda n:f"{n:,} B",116850,[blue,green,blue,green])
cap("Figure 3. Bytes received at cloud ingress. The two full-record totals differ because the inference replay uses the 80 held-out rows. Headers and return traffic are excluded.")
p("Replacing 24 fields with six flags saved 78.2% of cloud body bytes. Keeping six values saved 77.7%. Both edge paths removed 18 keys. For classification, the edge also received 116,850 bytes from the client. Counting both request hops gives 142,850 bytes, more than direct transmission.")
modes=[("direct","Audit direct"),("edge","Audit edge"),("aiDirect","AI direct"),("aiEdge","AI edge")]
rows=[["Route","Load","Mean","p50","p95","Req/s","Cloud %","Edge %"]]
for n in [1,8]:
    for mode,label in modes:
        v=[med(mode,n,lambda t:t[k]) for k in ["mean","p50","p95","rps"]]
        cpu=[f"{med(mode,n,lambda t:t['services'][r]['cpuPct']):.1f}" if r=="cloud" or mode in ["edge","aiEdge"] else "-" for r in ["cloud","edge"]]
        rows.append([label,n,*[f"{a:.2f}" for a in v[:3]],f"{v[3]:.0f}",*cpu])
table(rows,[98,42,50,50,52,60,65,56],21,9.4)
cap("Table 3. Median of four trial statistics per condition. Latency is in ms. Load is simultaneous client requests. A dash means the route bypassed the edge. Trials use nearest-rank p95.")
p("At eight concurrent calls the median trial p95 for AI rose from 5.81 to 24.56 ms. Edge AI trial p95 ranged from 15.12 to 74.72 ms. This variation argues against interpreting a single run as a stable tail estimate.")
p("CPU is user plus system time divided by trial wall time, expressed as a percentage of one core. Short trials can slightly exceed 100% because sampling and scheduling windows differ. Median end-of-trial resident memory across conditions ranged from 71 to 72 MiB for the cloud and 84 to 85 MiB for the edge, rounded to whole MiB. The raw logs also include sampled process high-water marks.")
end()

page("Measured results   /   AI","6.1   Prediction and explainability")
p("The full logistic baseline correctly classified 399 of 400 held-out labels. The GPU-trained model did not outperform it on all inputs. With six fields, boosting classified two more rows correctly than logistic regression. These small differences are descriptive and may change under different splits.")
rows=[["Classifier","AUC","Accuracy","Precision","Recall","Specificity","F1","FP / FN"]]
for k,label in [("logistic_full","Logistic 24"),("logistic_six","Logistic 6"),("xgb_full","Boosted 24"),("xgb_six","Boosted 6")]:
    d=models[k]["pooled"]
    rows.append([label,f"{d['auc']:.5f}",*[f"{100*d[q]:.2f}" for q in ["accuracy","precision","sensitivity","specificity","f1"]],str(d["fp"])+" / "+str(d["fn"])])
table(rows,[87,58,62,60,51,66,50,52],24,9.3)
cap("Table 4. Pooled out-of-fold results. AUC uses the 0 to 1 scale. Accuracy, precision, recall, specificity and F1 are percentages. FP and FN count false positives and false negatives for the recorded CKD label.")
p("The full boosted model made three errors of each type. The reduced model made no false positives and missed nine positives, so sensitivity fell from 98.8% to 96.4%. Fold AUC ranged from 0.9953 to 1.0000 for full boosting and 0.9833 to 0.9990 for reduced boosting. Pooled AUC compares scores across folds and can differ from their average.")
h("6.2   Which inputs influenced the model?")
imp=models["xgb_six"]["meanAbsShap"]
bars(["Specific gravity","Hypertension","Urine albumin","Diabetes","Age","Blood pressure"],[imp[k] for k in ["sg","htn","al","dm","age","bp"]],lambda n:f"{n:.3f}",1.8,[green]*6)
cap("Figure 4. Mean absolute contribution to the reduced model's raw log-odds margin over held-out records. Larger values mean a stronger average change in the model output, in either direction.")
p("Hemoglobin (1.866), urine specific gravity (1.199) and serum creatinine (0.906) had the largest average absolute contributions in the full model. The reduced model could no longer use two of these fields. Its largest contributions came from specific gravity, hypertension and albumin.")
call("Feature contributions describe the fitted models on this export. They do not establish biological causes, clinical thresholds or a recommended test panel.")
end()

page("Paired results   /   RQ1","6.3   Which labels changed?")
p("Counting total errors hides two changes. With 24 predictors, XGBoost missed three CKD labels and raised three false alarms. With six predictors, it missed nine CKD labels and raised no false alarms. A net increase of three errors therefore includes six additional missed positives.")
review=json.loads(Path("evidence/ml-review.json").read_text(encoding="utf-8"))
rows=[["Model and recorded class","Both correct","New errors","Recovered","Both wrong"]]
for model,name in [("logistic","Logistic"),("xgb","XGBoost")]:
    for label,title in [("ckd","CKD"),("notckd","non-CKD")]:
        pair=review["pairs"][model][label]
        rows.append([f"{name}, {title}",pair["bothCorrect"],*[len(pair[key]) for key in ("newErrors","recovered","bothWrong")]])
table(rows,[157,91,86,80,85],24,9.5)
cap("Table 5. Each CKD row totals 250 labels. Each non-CKD row totals 150. New errors are full-model successes that became errors with six fields. Recovered rows changed in the other direction.")
h("Following the same records")
p("The reduced XGBoost model lost eight correct positive predictions and recovered two, public rows 1 and 244. Both versions missed row 168. The reduced logistic model missed all nine of the reduced XGBoost misses plus rows 182 and 248. Switching classifier alone left the nine shared misses unresolved.")
p("All nine shared misses recorded no hypertension and no diabetes, compared with 63 of the 241 positive records correctly classified by reduced XGBoost. Six of nine combined albumin code 0 with specific gravity 1.020. Only one of 241 correctly identified positives had that combination. The other three misses lacked both urine fields.")
p("The reduced model loses access to hemoglobin and serum creatinine. Missing values also make some records less distinguishable after imputation. These retrospective patterns cannot isolate the effect of any single input. A new cohort would be needed to test a revised field set.")
h("Independent execution of the training code")
p("A second run on an RTX 4060 Laptop GPU reproduced all 1,600 held-out scores with the same seed and pinned ML packages on Python 3.12.16. CPU training changed individual XGBoost scores by up to 0.0729 for the full model and 0.0498 for the reduced model. All decisions agreed at 0.50. Both runs checked SHAP additivity.")
call("Reproduction on the same records checks the implementation. It gives no estimate of performance in a new patient population.")
end()

page("Protection and cost   /   RQ2 and RQ3","6.4   Service access and VM placement")
h("What the service checks established")
p("Each service accepted its assigned route credentials. The two credentials held by the edge for upstream calls failed on both full-input cloud routes. Both reduced routes rejected an extra label. A repeat connector test submitted all four forms. During an outage, both edge calls returned HTTP 502. The reduced route worked again after restart.")
p("Both containers ran as a non-root user with read-only filesystems and read-only mounts. Neither application directory contained a CSV. Only the cloud held the fitted models. These checks cover the Compose deployment. They leave host and emulator disk encryption unverified. The bearer tokens have no built-in expiry and the local ADB hop uses HTTP.")
h("Measuring the cost of splitting the services")
p("A separate experiment ran on one host with Debian 12 guests, each with two virtual CPUs and 2 GiB of RAM. A client outside the guests replayed the same four routes at both loads. In the two-guest cases the edge and cloud occupied separate guests. We ran two passes in opposite order for each placement, giving eight runs and 102,400 timed requests.")
with Path("evidence/local-vm-2026-12-18/comparison.csv").open(encoding="utf-8", newline="") as stream:
    comparisons=list(csv.DictReader(stream))
rows=[["Placement","CPU (core-s)","RAM (MiB)","Disk R / W (KiB)","NIC (MiB)","Req/s"]]
for item in comparisons:
    count,kind=item["case"].split("-")
    label=count+(" VM, " if count=="1" else " VMs, ")+kind.capitalize()
    busy,ram,read,write,net,rps=[float(item[k]) for k in ("busy_s","ram_mib","read_kib","write_kib","network_mib","timed_rps")]
    rows.append([label,f"{busy:.2f}",f"{ram:.1f}",f"{read:.0f} / {write:.0f}",f"{net:.2f}",f"{rps:.0f}"])
table(rows,[113,82,77,98,75,60],23,9.5)
cap("Table 6. Means of two passes. Resource counters include warm-ups and sum active guests. NIC counts include both ends of cross-guest traffic. Throughput uses timed calls only. Disk values show reads and writes.")
p("Native Node.js delivered 615 requests/s on one VM, ahead of Docker at 575. With two guests the order reversed, at 454 and 486 requests/s respectively. Splitting services increased memory and network activity in both modes. Two passes on a shared host give little evidence of a general runtime advantage.")
call("Table 3 measures service processes. Table 6 includes the guest operating systems. Treat their CPU and memory figures separately.")
end()

page("Interpretation","7   Discussion and limitations")
h("RQ1   Where the privacy gain occurs")
p("The availability task admits a precise transformation. The cloud needs the identity of absent fields, so values add no utility to that computation. The classification task differs. The same number of keys can carry much more information when they contain ages, laboratory measurements and condition indicators. Field counts alone therefore understate the difference between the two routes.")
h("RQ2   What remains exposed")
p("The deployment reduces what reaches the cloud, while shifting trust to the connector and edge. Even a pattern of missing values can narrow the set of matching public rows. We measured disclosure by schema and bytes, without claiming anonymity, differential privacy or resistance to linkage attacks.")
h("RQ3   When would the extra hop be justified?")
p("A central edge filter is useful when a group manages many configurable clients and wants to enforce a consistent outgoing schema. If the client itself can reliably derive the flags, transmitting them directly could eliminate a service hop. That alternative deserves its own comparison before selecting a deployment architecture.")
p("The edge required a second process and more client time. Lower cloud CPU utilization on the edge path can reflect fewer requests completed per second. It does not by itself show a reduction in total computing work. Narrower payloads could help on a constrained link, but this study did not simulate one.")
h("Limits of generalization")
p("The main experiment shared one Docker Desktop host and the VM comparison used a local network. We did not measure cellular energy, remote network delay, concurrent phone users or transport-layer bytes. Each run used four rounds with warm services. Process memory excludes other host and container overhead.")
p("The small, retrospective cohort has no external validation set, longitudinal outcomes or reliable basis for inferring future progression. Single-split-seed estimates can be optimistic. Replaying a row on Android gives no evidence of patient engagement or usability.")
h("8   Conclusion and future work")
p("The edge preserved the exact completeness answer and reduced the amount of information sent to the cloud. The classification filter increased missed positive labels. Route controls limited disclosure to the cloud, while the connector and edge still required trust. Next steps are a phone-side control, independently hosted services, varied network conditions and an external licensed cohort before considering any extension beyond research.")
end()
page("Sources and artifacts","References")
refs=[
("Singh et al. (2019). Patients’ and nephrologists’ evaluation of patient-facing smartphone apps for CKD. Clinical Journal of the American Society of Nephrology.","10.2215/CJN.10370818"),
("Ong et al. (2021). Digital applications targeting medication safety in ambulatory high-risk CKD patients. Clinical Journal of the American Society of Nephrology.","10.2215/CJN.15020920"),
("Rocco et al. (2023). Fluid intake management in maintenance hemodialysis using a smartphone-based application. Kidney Medicine.","10.1016/j.xkme.2023.100703"),
("Lambert et al. (2022). Tailoring mobile data collection for intervention research in a challenging context. JMIR Formative Research.","10.2196/29856"),
("Rubini, Soundarapandian and Eswaran (2015). Chronic Kidney Disease [dataset]. UCI Machine Learning Repository. CC BY 4.0.","10.24432/C5G020"),
("Santos et al. (2018). Analyzing the availability and performance of an e-health system integrated with edge, fog and cloud infrastructures. Journal of Cloud Computing.","10.1186/s13677-018-0118-3"),
("AlQahtani (2023). An evaluation of e-health service performance through the integration of 5G IoT, fog, and cloud computing. Sensors.","10.3390/s23115006"),
("Misir, Mitra and Samanta (2017). A reduced set of features for chronic kidney disease prediction. Journal of Pathology Informatics.","10.4103/jpi.jpi_88_16"),
("Groenwold (2020). Informative missingness in electronic health record systems. Diagnostic and Prognostic Research.","10.1186/s41512-020-00077-0"),
("Chen and Guestrin (2016). XGBoost. A scalable tree boosting system. ACM SIGKDD.","10.1145/2939672.2939785"),
("Lundberg and Lee (2017). A unified approach to interpreting model predictions. Advances in Neural Information Processing Systems 30.","NeurIPS proceedings"),
("Aljedaani and Babar (2021). Challenges with developing secure mobile health applications. JMIR mHealth and uHealth.","10.2196/15654"),
("Bahmani et al. (2021). A scalable, secure, and interoperable platform for deep data-driven health management. Nature Communications.","10.1038/s41467-021-26040-1"),
("Kapoor and Narayanan (2023). Leakage and the reproducibility crisis in machine-learning-based science. Patterns.","10.1016/j.patter.2023.100804"),
("Christodoulou et al. (2019). A systematic review shows no performance benefit of machine learning over logistic regression for clinical prediction models. Journal of Clinical Epidemiology.","10.1016/j.jclinepi.2019.02.004")]
for i,(title,key) in enumerate(refs,1):
    url="https://doi.org/"+key if i!=11 else "https://proceedings.neurips.cc/paper_files/paper/2017/hash/8a20a8621978632d76c43dfd28b67767-Abstract.html"
    p(f'<b>[{i}]</b> {title} <link href="{url}" color="{green}"><u>{key}</u></link>',10,13.4,6)
h("Reproduction materials and team roles")
p("G4 assignments covered deployment and evaluation (Aymane Boughaleb), training and error analysis (Hamza Barchan), Android and cloud integration (Soulaymane Essate), and edge access controls (Abdelalime Lahbib).",10,14,7)
p(f'The <link href="{repo}" color="{green}"><u>project repository</u></link> contains the source export, training code, container configuration, validation scores and timings. See the accompanying technical guide for the commands. The trial explorer opens offline.')
cap("The public data are used under CC BY 4.0. Derived records have trimmed fields, normalized missing values and no label during transmission. Attribution and the original checksum are in data/README.md.")
end()
finish()
