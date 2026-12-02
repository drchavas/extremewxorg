# Frank & Young (2007) revisited with IBTrACS

`fy2007_ibtracs.ipynb` is the single source for the report. To run it in Colab, upload it (File → Upload notebook) and choose Runtime → Run all. It downloads IBTrACS v04r01, MEI.v2, RONI and ONI on its own. A full run takes well under a minute after the download (about 145 MB), and nothing needs installing.

The notebook writes the following to `results/`, in report order:

| Report section | Notebook output |
|---|---|
| §2–3 data check | `table1_validation.csv` |
| §3 Reproduce F&Y + new variables | `figure1_reproduction.png`, `table2_reproduction_1985_2003.csv` |
| §4 Extend to 2004–2025 | `figure2_extension.png`, `table3_extension.csv` |
| §5 Sensitivity tests | `figure3_sensitivity.png`, `table4_sensitivity.csv`, `table4b_enso_removal_by_period.csv`, `table5a_enso_correlations.csv`, `table5b_pair_contributions.csv` |

All resampling uses seed 42 with 10,000 resamples. The `results/` folder here comes from the executed notebook, so a rerun reproduces it exactly, unless IBTrACS has been updated since 30 Nov 2026.
