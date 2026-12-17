# Demonstration transcript

The recording combines Android emulator footage, selected execution logs, the offline explorer and synthesized English narration. Times are approximate.

## 00:00  What reaches the cloud?

We replay four hundred public kidney records through an existing Android app. We ask how much information we can keep away from the cloud, and what that costs in response time and classification errors.

## 00:14  Start with the public export

Clone the project. Install Node dependencies with N P M C I. Run the tests, then run the data audit. The checksum protects the exact export. Only one hundred and fifty eight rows have every predictor. We keep all four hundred.

## 00:32  Train on paired folds

The repository includes trained models. To reproduce them, run the Python training script in the pinned environment. The RTX twenty sixty ran ten boosted fits. Each validation fold contains eighty rows. Training medians are fitted separately inside each fold. Logistic regression provides a CPU baseline.

## 00:56  Start two HTTPS services

Run lab up with Docker Desktop running. The script creates local certificates and route credentials. Compose starts separate containers with one CPU and one hundred and ninety two megabytes of memory each. Lab check verifies access restrictions and checks one hundred and sixty held out scores against Python.

## 01:17  Connect ODK Collect

Start the local connector and reverse the Android test port with ADB. In Collect, add the printed project URL manually. Keep the token private. Download all four forms. Each one lets us select a public example without entering personal information.

## 01:37  Check public row 1

Start the direct cloud form. Enter one, review the missing fields, finalize, and send. This example lacks sodium and potassium. The cloud receives all twenty four fields. It reports four of six measurements present and two hundred and ninety one bytes.

## 01:58  Replace values with flags

Repeat the same example through the edge filter. The edge discards eighteen fields and transforms the other six into yes or no flags. The cloud gives the same answer using sixty five bytes. The phone and connector still have access to the public record.

## 02:16  Score a held-out example

For classification, we need actual values. Select AI direct and choose example two. This row belongs to the first validation fold. The full model sees twenty four inputs, and returns a research score of zero point nine seven eight. It is a score for a dataset label, with no clinical interpretation.

## 02:39  Send six selected values

Now repeat row two with AI via edge. The filter keeps age, blood pressure, hypertension, diabetes, urine albumin and specific gravity. This model receives sixty three bytes and gives a score of zero point nine six five. The other eighteen fields stay outside the cloud.

## 03:00  Measure the four paths

Pause mobile submissions and run the benchmark for four rounds. We rotate the routes, and test one and eight requests in flight. Across thirty two trials, the two services processed twelve thousand eight hundred measured calls, excluding warm ups. We check every answer and count bytes at the cloud.

## 03:21  Completeness

In the results explorer, select missing fields. The direct route sends more than a hundred and sixteen thousand bytes per trial. The edge cuts cloud ingress by seventy eight point two percent with exact agreement. The extra hop increases response time.

## 03:40  Classification

Switch to classification. The smaller request cuts cloud ingress by seventy seven point seven percent. With one request in flight the median rises from one point two seven to two point five milliseconds. These measurements start at the JSON client and exclude the Android upload.

## 04:00  Concurrent load

Now choose eight simultaneous requests. The edge uses roughly one core. Median trial p ninety five latency on the reduced path rises to about twenty five milliseconds. The result depends on load and placement.

## 04:17  Inspect a single round

Select round one to see the variation. This round has a much slower tail than the median across all rounds. Use the per request C S V for detailed analysis. The measurements come from two containers on one machine.

## 04:33  Where errors changed

Compare the four hundred predictions made outside the training folds. The full boosted model misses three positive labels. The smaller model misses nine. Hemoglobin has the largest average absolute SHAP contribution in the full model. Specific gravity leads the reduced model. The contributions explain this model only.

## 04:57  Minimize for the task

Use flags when the question is about completeness. A classifier trades a smaller payload for a different pattern of errors. Counting both network hops increases total traffic. To finish, close the connector, remove the ADB mapping, and run lab down. All code, data attribution and experimental evidence are included in the project.
