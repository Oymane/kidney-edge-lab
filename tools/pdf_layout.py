"""Compile the LaTeX submission in isolation. Requires pdfLaTeX and BibTeX."""
import argparse
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "submission"
SOURCE = OUTPUT / "latex"
REPORTS = {
    "paper": "Research-paper",
    "progress": "G4-Research-Questions-and-Progress",
    "guide": "Technical-guide",
}


def run(folder, *args):
    process = subprocess.run(args, cwd=folder, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                             text=True, errors="replace")
    if process.returncode:
        raise SystemExit(process.stdout[-3500:])


def compile_report(folder, kind):
    name = REPORTS[kind]
    command = ("pdflatex", "-no-shell-escape", "-halt-on-error", "-file-line-error",
               "-interaction=nonstopmode", name + ".tex")
    run(folder, *command)
    if kind == "paper":
        run(folder, "bibtex", name)
        run(folder, *command)
    run(folder, *command)
    log = (folder / (name + ".log")).read_text(encoding="utf-8", errors="replace")
    if "undefined references" in log or "undefined citations" in log:
        raise SystemExit(f"Unresolved references in {name}. Check the source and bibliography.")
    print("Compiled", name + ".pdf", flush=True)


def build(*reports, archive=False):
    # Only include editable sources and public figures. Skip auxiliary files from local editors.
    with TemporaryDirectory(prefix="kidney-reports-") as tmp:
        folder = Path(tmp)
        for glob in ("*.tex", "*.sty", "*.bib", "figures/*.png", "README.md"):
            for path in SOURCE.glob(glob):
                dest = folder / path.relative_to(SOURCE)
                dest.parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(path, dest)
        if archive:
            target = ROOT / "results" / "Kidney-Edge-Lab-LaTeX.zip"
            target.parent.mkdir(parents=True, exist_ok=True)
            with ZipFile(target, "w", compression=ZIP_DEFLATED) as bundle:
                for path in sorted(folder.rglob("*")):
                    if path.is_file():
                        bundle.write(path, path.relative_to(folder).as_posix())
            print("Source archive", target, flush=True)
        for kind in reports:
            compile_report(folder, kind)
        # Leave the current PDFs intact if any document fails to compile.
        for kind in reports:
            file = REPORTS[kind] + ".pdf"
            shutil.copyfile(folder / file, OUTPUT / file)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", nargs="?", default="all", choices=["all", *REPORTS])
    parser.add_argument("--zip", action="store_true", help="Also create a portable Overleaf project")
    args = parser.parse_args()
    build(*(REPORTS if args.report == "all" else [args.report]), archive=args.zip)
