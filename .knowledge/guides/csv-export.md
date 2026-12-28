---
id: csv-export
type: authoritative-reference
title: Download Museums as CSV
source_of_truth:
  - site/src/pages/BrowsePage.tsx
---

# Download Museums as CSV

1. Open [Browse](https://museum.makeboldspark.com/browse) and set the filters you want.
2. Select **Download CSV**. The number on the button is the number of museums in the file.

The file holds every museum that matches the filters, not only the current page, in the order shown. It is
UTF-8, and its name includes the date and the state, domain and "full only" filters, for example
`museums-2026-01-20-California-Art.csv`.

To open it in Google Sheets, choose **File > Import > Upload**. A blank cell means the value is not known, or
is not part of the browse list.

In the Priority Score column, a lower number means a higher priority.
