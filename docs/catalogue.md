# Section catalogue

`public/data/sections.json` holds 4,923 sections. They were compared with current reference tables on 26 December 2026. The app shows the result for each section.

| Result                                               | Sections |
| ---------------------------------------------------- | -------: |
| Checked: values taken from the reference table below |    2,292 |
| Not in AISC Shapes Database v16.0                    |      104 |
| Not confirmed: no current table could be read        |    2,527 |

87 of the sections that are not confirmed have listed properties that do not fit their listed dimensions, or a missing dimension. The app uses values computed from the dimensions for those with a conflict, and Find sections skips both kinds.

## References used

| Sections                                                       | Reference                                                                                                                                      |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| United States: W, M, S, HP, C, MC, WT, MT, ST, L, 2L, HSS      | AISC Shapes Database v16.0, read from the open-source package [steelpy](https://pypi.org/project/steelpy/) 1.1.1                               |
| Mexico: IR, IE, C, TR, LI, LD                                  | The same AISC tables, matched by size and mass                                                                                                 |
| Europe and Germany: IPE, HEA, HEB, HEM                         | EN 10365, read from [Eurocode Applied](https://eurocodeapplied.com/design/en1993/ipe-hea-heb-hem-design-properties)                            |
| United Kingdom and South Africa: UB, UC and tees cut from them | EN 10365:2017, read from the [SCI and BCSA Blue Book](https://www.steelforlifebluebook.co.uk/)                                                 |
| Equal and unequal angles, EN sizes                             | EN 10056-1:2017, Blue Book                                                                                                                     |
| Europe: square hollow sections                                 | EN 10210-2:2006, Blue Book                                                                                                                     |
| India: beams, channels and angles                              | IS 808:2021, read from a [transcription](https://speakarch.com/tools/steel-section-properties/). The standard itself was not read.             |
| Pipes named STD and XS                                         | Sizes from the AISC table, properties calculated. These use the full nominal wall. AISC design tables use a wall about 7% thinner (0.93 times) |

## Not confirmed

- Japan, South Korea, China, Taiwan and Australia, except STD and XS pipes. JIS G 3192 was revised in 2024 and GB/T 11263 in 2024. Their tables were not available to read.
- India: ISHB, most of ISLB, most of ISJC and the tees. The transcription does not list them, which does not prove that they were withdrawn.
- European IPE and HE variants outside the main series, UPN and UAP channels, DIN I sections and tees, and older UK and South African channels.
- Mexican hollow sections. They appear to use the full nominal wall, so they may be about 7% stronger than tubes designed to AISC rules.

## Recalculated values

Some sections that are not confirmed had values that did not fit their dimensions. These were recalculated:

- plastic modulus of I and H sections, including the fillets or the flange taper. The parallel flange formula is within 0.6% of 260 EN sections.
- warping constant of channels
- properties of European square tubes, with EN 10210-2 corner radii (within 0.5% of 123 tubes)
- the two axes of Chinese tees, and web and flange thickness of Korean channels, which were swapped

IS 808 lists warping constants for channels that are about 28% higher than this calculation gives. The listed values are used.

## Row format

`[name, region, family, dimensions, mass, A, Ix, Iy, Sx, Sy, Zx, Zy, J, Cw, flags]` in mm, kg/m and cm. The flags are listed as `ROW` in `src/engine/section/catalogue.ts`.
