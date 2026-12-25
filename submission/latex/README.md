# Kidney Edge Lab reports

The project uses the standard LaTeX article class and its default fonts. All sources, BibTeX records and grayscale screenshots needed to compile are in this directory.

## Overleaf

Upload the ZIP as a new project. Set the compiler to pdfLaTeX and select `main.tex`. The research paper is the default. To compile another document, change the active input line in `main.tex`. Keep only one input active. Each of the three files below can also serve as the main document.

| Source | Contents |
|---|---|
| [Research-paper.tex](Research-paper.tex) | Research questions, methods, results, discussion, limitations, references and Android evidence |
| [G4-Research-Questions-and-Progress.tex](G4-Research-Questions-and-Progress.tex) | Research questions, four assignments and verification results |
| [Technical-guide.tex](Technical-guide.tex) | Windows installation, Android workflow, training, audit and troubleshooting |

## Local compilation

Run these commands in the directory containing `main.tex`. Use an up-to-date LaTeX distribution with pdfLaTeX and BibTeX.

```text
pdflatex main.tex
bibtex main
pdflatex main.tex
pdflatex main.tex
```

The guide and progress report need two pdfLaTeX passes and no BibTeX run. To build a named PDF, use its source filename in place of `main.tex` and its basename for BibTeX.

In a complete repository checkout, run `python tools/pdf_layout.py --zip` from the root to publish all three PDFs to `submission/` and generate `results/Kidney-Edge-Lab-LaTeX.zip`. The build runs in a temporary directory. Use `paper`, `progress` or `guide` as the optional positional argument to build only one report.

## Files and evidence

- `kidney-lab.sty` sets page dimensions and shared definitions. The diagram, cross-validation layout and shared tables are editable TeX inputs.
- `references.bib` contains the 15 works cited by the paper. Numbers and citations resolve with BibTeX.
- `figures/` contains grayscale print copies of the original ODK Collect screenshots. The forms and combined receipts come from [the Android review](https://github.com/Oymane/kidney-edge-lab/tree/main/docs/android-2026-12-18). The individual check and classification workflows come from [the demonstration](https://github.com/Oymane/kidney-edge-lab/tree/main/docs). The original files remain unchanged. The combined view is cropped in `android-receipts.tex` to make the results legible.
- The tables describe the saved [project evidence](https://github.com/Oymane/kidney-edge-lab/tree/main/evidence). Compilation is offline and does not run models, query services or replace evidence. If reporting a new experiment, check the values and interpretation against its logs before rebuilding.
