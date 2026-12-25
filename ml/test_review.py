"""Offline regression tests for paired comparisons. Run python -m unittest ml.test_review."""
import json
import statistics
import unittest
from copy import deepcopy

from ml.review import ROOT, compare, paired, read_csv, read_run, review


class ReviewTest(unittest.TestCase):
    def test_cutoff_and_pairing(self):
        rows = [dict(class_index="1", public_row=i, xgb_full=a, xgb_six=b)
                for i, (a,b) in enumerate([(.5,.5), (.4,.5), (.5,.4), (.4,.4)], 1)]
        self.assertEqual(paired(rows, "xgb", 1),
                         dict(bothCorrect=1, recovered=[2], newErrors=[3], bothWrong=[4]))

    def test_published_transitions(self):
        result = review()
        for family, counts in [("logistic", (11,1,0)), ("xgb", (8,2,1))]:
            ck = result["pairs"][family]["ckd"]
            self.assertEqual(tuple(len(ck[k]) for k in ("newErrors","recovered","bothWrong")), counts)
            self.assertEqual(ck["bothCorrect"] + sum(counts), 250)
        self.assertEqual(len(result["sharedSixMisses"]), 9)
        self.assertEqual(result["pairs"]["xgb"]["notckd"]["recovered"], [274, 320, 331])

    def test_exported_medians_use_only_fold_one_training_rows(self):
        rows = read_csv(ROOT / "data/uci-ckd.csv")
        oof = read_csv(ROOT / "evidence/oof.csv")
        training = [r for r,s in zip(rows, oof) if s["fold"] != "1"]
        self.assertEqual(len(training), 320)
        for size in ["six", "full"]:
            model = json.loads((ROOT / f"models/{size}.json").read_text())
            self.assertEqual(len(model["trees"]), 80)
            for key, median in zip(model["fields"], model["medians"], strict=True):
                values = [r[key].strip() for r in training if r[key].strip() != "NaN"]
                expected = statistics.median(float(model["codes"].get(v,v)) for v in values)
                self.assertAlmostEqual(median, expected, delta=1e-5, msg=key)

    def test_misaligned_comparison_fails(self):
        path = ROOT / "data/uci-ckd.csv"
        labels = [int(r["class"].strip() == "ckd") for r in read_csv(path)]
        baseline = read_run(ROOT, path, labels)
        other = deepcopy(baseline)
        other[1][0]["fold"] = "2"
        with self.assertRaisesRegex(ValueError, "Fold assignments"):
            compare(baseline, other)
        with self.assertRaisesRegex(ValueError, "row mismatch"):
            read_run(ROOT, path, labels[::-1])
