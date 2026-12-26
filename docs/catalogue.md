# Section catalogue

`public/data/sections.json` holds 6,663 sections. They were compared with current reference tables on 26 December 2026. The app shows the result for each section.

| Result                                               | Sections |
| ---------------------------------------------------- | -------: |
| Checked: values taken from the reference table below |    4,032 |
| Not in AISC Shapes Database v16.0                    |      104 |
| Not confirmed: no current table could be read        |    2,527 |

87 of the sections that are not confirmed have listed properties that do not fit their listed dimensions, or a missing dimension. The app uses values computed from the dimensions for those with a conflict, and Find sections skips both kinds.

## References used

| Sections                                                                                             | Reference                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| United States: W, M, S, HP, C, MC, WT, MT, ST, L, 2L, HSS                                            | AISC Shapes Database v16.0, read from the open-source package [steelpy](https://pypi.org/project/steelpy/) 1.1.1                               |
| Mexico: IR, IE, C, TR, LI, LD                                                                        | The same AISC tables, matched by size and mass                                                                                                 |
| Europe and Germany: IPE, HEA, HEB, HEM                                                               | EN 10365, read from [Eurocode Applied](https://eurocodeapplied.com/design/en1993/ipe-hea-heb-hem-design-properties)                            |
| United Kingdom and South Africa: UB, UC, UBP, PFC, and South African tees cut from UB and UC         | EN 10365:2017, read from the [SCI and BCSA Blue Book](https://www.steelforlifebluebook.co.uk/)                                                 |
| Equal and unequal angles, EN sizes                                                                   | EN 10056-1:2017, Blue Book                                                                                                                     |
| United Kingdom and Europe: hollow sections, names ending in -HF are hot finished and -CF cold formed | EN 10210-2:2006 and EN 10219-2:2006, Blue Book. The 2019 editions replaced these                                                               |
| India: beams, channels and angles                                                                    | IS 808:2021, read from a [transcription](https://speakarch.com/tools/steel-section-properties/). The standard itself was not read.             |
| Pipes named STD and XS                                                                               | Sizes from the AISC table, properties calculated. These use the full nominal wall. AISC design tables use a wall about 7% thinner (0.93 times) |

## Not confirmed

- Japan, South Korea, China, Taiwan and Australia, except STD and XS pipes. JIS G 3192 was revised in 2024 and GB/T 11263 in 2024. Their tables were not available to read.
- India: ISHB, most of ISLB, most of ISJC and the tees. The transcription does not list them, which does not prove that they were withdrawn.
- European IPE and HE variants outside the main series, UPN and UAP channels, DIN I sections and tees, and older UK and South African channels.
- Mexican hollow sections. They appear to use the full nominal wall, so they may be about 7% stronger than tubes designed to AISC rules.

## Standards to get next

Editions were looked up on 26 December 2026. Confirm the edition before buying.

| Region      | Standard                                                            | Covers                                               |
| ----------- | ------------------------------------------------------------------- | ---------------------------------------------------- |
| India       | IS 808:2021, tables 3 and 4, and the heavy, light and junior tables | NPB, WPB, and ISHB, ISLB and ISJC if they are listed |
| India       | IS 4923:2017                                                        | Square and rectangular tubes                         |
| India       | IS 1161:2014                                                        | Round tubes                                          |
| Japan       | JIS G 3192:2024                                                     | H, I, channels and angles                            |
| Japan       | JIS G 3466:2025, JIS G 3444:2025                                    | Square, rectangular and round tubes                  |
| South Korea | KS D 3502:2022                                                      | H, I, channels and angles                            |
| China       | GB/T 11263-2024                                                     | H sections and tees                                  |
| China       | GB/T 706-2026                                                       | I, channels and angles                               |
| China       | GB/T 6728-2025                                                      | Cold formed hollow sections                          |
| Taiwan      | CNS 1490 (2020)                                                     | H, I, channels and angles                            |
| Australia   | AS/NZS 3679.1:2016, with a mill catalogue for section properties    | UB, UC, PFC and angles                               |
| Australia   | AS/NZS 1163:2016 with Amendment 1:2017                              | Hollow sections                                      |
| Europe      | EN 10365:2017, with a mill catalogue for section properties         | UPN, UAP, and the other IPE and HE series            |

## Recalculated values

Some sections that are not confirmed had values that did not fit their dimensions. These were recalculated:

- plastic modulus of I and H sections, including the fillets or the flange taper. The parallel flange formula is within 0.6% of 260 EN sections.
- warping constant of channels
- properties of European square tubes, with EN 10210-2 corner radii (within 0.5% of 123 tubes)
- the two axes of Chinese tees, and web and flange thickness of Korean channels, which were swapped

IS 808 lists warping constants for channels that are about 28% higher than this calculation gives. The listed values are used.

## Row format

`[name, region, family, dimensions, mass, A, Ix, Iy, Sx, Sy, Zx, Zy, J, Cw, flags]` in mm, kg/m and cm. The flags are listed as `ROW` in `src/engine/section/catalogue.ts`.
