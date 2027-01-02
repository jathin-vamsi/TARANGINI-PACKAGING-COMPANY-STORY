(function () {
  "use strict";

  var UNIT_FACTORS = { rupees: 1, lakhs: 100000, crores: 10000000 };
  var VALID_FORMS = [
    "Incorporation",
    "Accounts",
    "Annual return",
    "Share allotment",
    "Loan registered",
    "Director left",
    "Director joined",
    "Loan repaid"
  ];

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isValidIsoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    return date.getFullYear() === parts[0] &&
      date.getMonth() === parts[1] - 1 &&
      date.getDate() === parts[2];
  }

  function normalizeDate(raw) {
    if (typeof raw !== "string") return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      return isValidIsoDate(raw) ? raw : null;
    }
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
      var parts = raw.split("/").map(Number);
      var iso = parts[2] + "-" +
        String(parts[1]).padStart(2, "0") + "-" +
        String(parts[0]).padStart(2, "0");
      return isValidIsoDate(iso) ? iso : null;
    }
    return null;
  }

  function displayDate(raw) {
    var iso = normalizeDate(raw);
    if (!iso) return String(raw);
    var parts = iso.split("-");
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function indianDigits(value) {
    var number = Number(value);
    var fixed = Number.isFinite(number) ? number.toFixed(Math.min(2, decimalPlaces(number))) : "0";
    var sign = fixed.charAt(0) === "-" ? "-" : "";
    if (sign) fixed = fixed.slice(1);
    fixed = fixed.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
    var split = fixed.split(".");
    var integer = split[0];
    var lastThree = integer.slice(-3);
    var other = integer.slice(0, -3);
    if (other) lastThree = "," + lastThree;
    var grouped = other.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + lastThree;
    return sign + grouped + (split[1] ? "." + split[1].padEnd(2, "0") : "");
  }

  function decimalPlaces(value) {
    var text = String(value);
    var index = text.indexOf(".");
    return index === -1 ? 0 : Math.min(2, text.length - index - 1);
  }

  function formatINR(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    var number = Number(value);
    var sign = number < 0 ? "-" : "";
    var absolute = Math.abs(number);
    return sign + "Rs " + indianDigits(absolute);
  }

  function formatProfit(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    var number = Number(value);
    if (number < 0) return "-Rs " + indianDigits(Math.abs(number)) + " loss";
    return "Rs " + indianDigits(number);
  }

  function formatPercent(value) {
    return value === null || !Number.isFinite(value) ? "—" : value.toFixed(2) + "%";
  }

  function convertMoney(record, field) {
    if (!Object.prototype.hasOwnProperty.call(record, field)) return null;
    if (!Object.prototype.hasOwnProperty.call(UNIT_FACTORS, record.unit)) return null;
    var value = record[field];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return value * UNIT_FACTORS[record.unit];
  }

  function isValidFinancialYear(value) {
    if (typeof value !== "string") return false;
    var match = /^(\d{4})-(\d{2})$/.exec(value);
    if (!match) return false;
    var start = Number(match[1]);
    var end = Number(match[2]);
    return end === (start + 1) % 100;
  }

  function financialYearStart(year) {
    return Number(String(year).slice(0, 4));
  }

  function financialYearFromStart(start) {
    return String(start) + "-" + String(start + 1).slice(-2);
  }

  function financialYearFromDate(isoDate) {
    var parts = isoDate.split("-").map(Number);
    var start = parts[1] >= 4 ? parts[0] : parts[0] - 1;
    return financialYearFromStart(start);
  }

  function buildYearList(records) {
    var seen = {};
    records.forEach(function (record) {
      if (record.financial_year) {
        seen[record.financial_year] = true;
      } else if (record._normalizedDate) {
        seen[financialYearFromDate(record._normalizedDate)] = true;
      }
    });
    var keys = Object.keys(seen).sort();
    if (!keys.length) return [];
    var first = financialYearStart(keys[0]);
    var last = financialYearStart(keys[keys.length - 1]);
    var years = [];
    for (var year = first; year <= last; year += 1) {
      years.push(financialYearFromStart(year));
    }
    return years;
  }

  function joinList(items, conjunction) {
    if (!items.length) return "";
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + " " + conjunction + " " + items[1];
    return items.slice(0, -1).join(", ") + ", " + conjunction + " " +
      items[items.length - 1];
  }

  function westernNumber(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function daysBetween(startIso, endIso) {
    var start = new Date(startIso + "T00:00:00Z").getTime();
    var end = new Date(endIso + "T00:00:00Z").getTime();
    return Math.round((end - start) / 86400000);
  }

  function findLoanConflicts(records) {
    var registered = records.filter(function (record) {
      return record.form === "Loan registered";
    });
    var repaid = records.filter(function (record) {
      return record.form === "Loan repaid";
    });
    var conflicts = [];
    repaid.forEach(function (repayment) {
      registered.forEach(function (loan) {
        if (loan.lender === repayment.lender &&
            loan.amount_inr === repayment.amount_inr &&
            repayment._normalizedDate < loan._normalizedDate) {
          conflicts.push({ registered: loan, repaid: repayment });
        }
      });
    });
    return conflicts;
  }

  function isSuspiciousUnitRow(row, index, rows) {
    if (!row.canonical || row.revenue === null || row.revenue <= 0) return false;
    var previous = null;
    var next = null;
    for (var i = index - 1; i >= 0; i -= 1) {
      if (rows[i].canonical && rows[i].revenue !== null && rows[i].revenue > 0) {
        previous = rows[i];
        break;
      }
    }
    for (var j = index + 1; j < rows.length; j += 1) {
      if (rows[j].canonical && rows[j].revenue !== null && rows[j].revenue > 0) {
        next = rows[j];
        break;
      }
    }
    if (!previous || !next) return false;
    return row.revenue < previous.revenue * 0.1 &&
      row.revenue < next.revenue * 0.1;
  }

  function validateData(data) {
    var errors = [];
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { valid: false, errors: ["Root must be an object."] };
    }
    if (typeof data.company !== "string" || data.company.trim() === "") {
      errors.push("Missing or invalid required field: company.");
    }
    if (data.note !== undefined && typeof data.note !== "string") {
      errors.push("Optional field note must be a string.");
    }
    if (!Array.isArray(data.filings)) {
      errors.push("Missing required filings array.");
      return { valid: false, errors: errors };
    }

    data.filings.forEach(function (record, index) {
      var label = "Record " + (index + 1);
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        errors.push(label + ": must be an object.");
        return;
      }
      if (typeof record.id !== "string" || record.id.trim() === "") {
        errors.push(label + ": missing or invalid id.");
      }
      if (typeof record.form !== "string" || VALID_FORMS.indexOf(record.form) === -1) {
        errors.push(label + ": missing or unknown form.");
      }
      if (typeof record.filed !== "string" || !normalizeDate(record.filed)) {
        errors.push(label + ": invalid filed date \"" + record.filed + "\".");
      }
      if (!(record.financial_year === null ||
          isValidFinancialYear(record.financial_year))) {
        errors.push(label + ": invalid financial_year \"" + record.financial_year + "\".");
      }
      if (record.form === "Accounts") {
        if (!Object.prototype.hasOwnProperty.call(UNIT_FACTORS, record.unit)) {
          errors.push(label + ": unknown money unit \"" + record.unit + "\".");
        }
        if (typeof record.revenue !== "number" || !Number.isFinite(record.revenue)) {
          errors.push(label + ": invalid revenue.");
        }
        if (typeof record.profit !== "number" || !Number.isFinite(record.profit)) {
          errors.push(label + ": invalid profit.");
        }
      }
      if (record.form === "Share allotment") {
        if (typeof record.shares !== "number") errors.push(label + ": invalid shares.");
        if (typeof record.raised_inr !== "number") errors.push(label + ": invalid raised_inr.");
      }
      if (record.form === "Loan registered" || record.form === "Loan repaid") {
        if (typeof record.amount_inr !== "number") errors.push(label + ": invalid amount_inr.");
      }
      if (record.form === "Annual return" && typeof record.shareholders !== "number") {
        errors.push(label + ": invalid shareholders.");
      }
    });
    return { valid: errors.length === 0, errors: errors };
  }

  function cleanAndNormalize(data) {
    var seenExact = new Set();
    var duplicateCount = 0;
    var duplicates = [];
    var conflicts = [];
    var records = [];
    var idMap = new Map();

    data.filings.forEach(function (raw) {
      var clone = Object.assign({}, raw);
      clone._normalizedDate = normalizeDate(raw.filed);

      if (clone.form === "Accounts") {
        clone._revenueINR = convertMoney(raw, "revenue");
        clone._profitINR = convertMoney(raw, "profit");
      }

      var exactKeyRecord = Object.assign({}, clone);
      exactKeyRecord.filed = clone._normalizedDate;
      delete exactKeyRecord._normalizedDate;
      var exactKey = JSON.stringify(exactKeyRecord);
      if (seenExact.has(exactKey)) {
        duplicateCount += 1;
        duplicates.push({
          id: raw.id,
          financial_year: raw.financial_year
        });
        return;
      }
      seenExact.add(exactKey);

      if (idMap.has(raw.id)) {
        var prior = idMap.get(raw.id);
        if (JSON.stringify(prior) !== JSON.stringify(raw)) {
          conflicts.push(raw.id);
        }
      } else {
        idMap.set(raw.id, raw);
      }
      records.push(clone);
    });

    records.sort(function (a, b) {
      var dateCompare = (a._normalizedDate || "").localeCompare(b._normalizedDate || "");
      if (dateCompare !== 0) return dateCompare;
      return a.id.localeCompare(b.id);
    });

    return {
      records: records,
      duplicateCount: duplicateCount,
      duplicates: duplicates,
      conflicts: conflicts
    };
  }

  function reconcileAccounts(records) {
    var canonical = {};
    var history = {};
    records.filter(function (record) {
      return record.form === "Accounts";
    }).forEach(function (record) {
      var year = record.financial_year;
      if (!year) return;
      if (!canonical[year]) {
        canonical[year] = record;
        return;
      }
      if (record.note === "Revised" ||
          record._normalizedDate > canonical[year]._normalizedDate) {
        if (canonical[year].id !== record.id) {
          if (!history[year]) history[year] = [];
          history[year].push(canonical[year]);
        }
        canonical[year] = record;
      } else if (!history[year]) {
        history[year] = [record];
      } else {
        history[year].push(record);
      }
    });
    return { canonical: canonical, history: history };
  }

  function calculateMargin(profit, revenue) {
    if (revenue === null || revenue <= 0 || !Number.isFinite(revenue)) return null;
    return (profit / revenue) * 100;
  }

  function calculateCAGR(start, end, years) {
    if (!(start > 0) || !(end > 0) || !(years > 0)) return null;
    return (Math.pow(end / start, 1 / years) - 1) * 100;
  }

  function buildStory(data) {
    var validation = validateData(data);
    var story = {
      company: data && typeof data.company === "string" ? data.company : "",
      disclaimer: data && typeof data.note === "string" ? data.note : "",
      headline: "",
      takeaways: [],
      kpis: null,
      years: [],
      timeline: [],
      findings: [],
      errors: validation.errors,
      duplicateCount: 0,
      duplicates: [],
      conflicts: [],
      sourceCounts: { raw: 0, cleaned: 0 }
    };

    if (!validation.valid) return story;

    var cleaned = cleanAndNormalize(data);
    var reconciled = reconcileAccounts(cleaned.records);
    story.sourceCounts.raw = data.filings.length;
    story.sourceCounts.cleaned = cleaned.records.length;
    story.duplicateCount = cleaned.duplicateCount;
    story.duplicates = cleaned.duplicates;
    story.conflicts = cleaned.conflicts;

    var dynamicYears = buildYearList(cleaned.records);
    var yearRows = dynamicYears.map(function (year) {
      var canonical = reconciled.canonical[year] || null;
      var oldRecords = (reconciled.history[year] || []).filter(function (record) {
        return record.id !== (canonical && canonical.id);
      });
      var revenue = canonical ? canonical._revenueINR : null;
      var profit = canonical ? canonical._profitINR : null;
      var margin = canonical ? calculateMargin(profit, revenue) : null;
      return {
        year: year,
        canonical: canonical,
        history: oldRecords,
        revenue: revenue,
        profit: profit,
        margin: margin,
        growth: null,
        checkUnit: false,
        noAccounts: !canonical
      };
    });

    yearRows.forEach(function (row, index) {
      row.checkUnit = isSuspiciousUnitRow(row, index, yearRows);
    });

    yearRows.forEach(function (row, index) {
      var previous = index > 0 ? yearRows[index - 1] : null;
      if (!previous || previous.noAccounts || previous.checkUnit ||
          row.noAccounts || row.checkUnit ||
          !row.canonical || !previous.canonical ||
          previous.revenue === null || previous.revenue <= 0 ||
          row.revenue === null) {
        row.growth = null;
      } else {
        row.growth = ((row.revenue - previous.revenue) / previous.revenue) * 100;
      }
    });

    story.years = yearRows;

    var accountRows = yearRows.filter(function (row) {
      return !!row.canonical;
    });
    var positiveRevenueRows = accountRows.filter(function (row) {
      return row.revenue !== null && row.revenue > 0;
    });
    var latestRow = accountRows.length ? accountRows[accountRows.length - 1] : null;
    var firstRow = positiveRevenueRows.length ? positiveRevenueRows[0] : null;
    var secondRow = positiveRevenueRows.length > 1 ? positiveRevenueRows[1] : null;
    var latest = latestRow ? latestRow.canonical : null;
    var first = firstRow ? firstRow.canonical : null;
    var second = secondRow ? secondRow.canonical : null;
    var latestRevenue = latest ? latest._revenueINR : null;
    var latestProfit = latest ? latest._profitINR : null;
    var latestMargin = latest ? calculateMargin(latestProfit, latestRevenue) : null;
    var firstCagrYears = firstRow && latestRow
      ? financialYearStart(latestRow.year) - financialYearStart(firstRow.year) : 0;
    var secondCagrYears = secondRow && latestRow
      ? financialYearStart(latestRow.year) - financialYearStart(secondRow.year) : 0;
    var firstCAGR = calculateCAGR(first ? first._revenueINR : null,
      latestRevenue, firstCagrYears);
    var secondCAGR = calculateCAGR(second ? second._revenueINR : null,
      latestRevenue, secondCagrYears);

    story.kpis = {
      revenue: latestRevenue,
      profit: latestProfit,
      margin: latestMargin,
      cagr: firstCAGR,
      cagrStart: firstRow ? firstRow.year : "",
      cagrEnd: latestRow ? latestRow.year : "",
      secondCagr: secondCAGR,
      secondCagrStart: secondRow ? secondRow.year : "",
      year: latestRow ? latestRow.year : ""
    };
    story.headline = firstRow && latestRow
      ? "Revenue grew from " + formatINR(first._revenueINR) +
        " to " + formatINR(latestRevenue) +
        " between FY" + firstRow.year + " and FY" + latestRow.year
      : "Revenue story unavailable";
    story.takeaways = [
      "Latest margin is " + formatPercent(latestMargin) + ".",
      "Revenue CAGR is " + formatPercent(firstCAGR) +
        (firstRow ? " from FY" + firstRow.year : "") + "."
    ];
    yearRows.forEach(function (row) {
      if (row.canonical && row.canonical.note === "Revised") {
        story.takeaways.push("FY" + row.year + " uses revised " +
          row.canonical.id + " as the main value.");
      }
      if (row.checkUnit) {
        story.takeaways.push("FY" + row.year +
          " is marked “Check unit” and is not used for growth.");
      }
    });

    var checkUnitIds = {};
    yearRows.forEach(function (row) {
      if (row.checkUnit && row.canonical) checkUnitIds[row.canonical.id] = true;
    });
    var loanConflicts = findLoanConflicts(cleaned.records);
    var conflictIds = {};
    loanConflicts.forEach(function (pair) {
      conflictIds[pair.registered.id] = true;
      conflictIds[pair.repaid.id] = true;
    });

    story.timeline = cleaned.records
      .map(function (record) {
        var year = record.financial_year;
        if (!year) {
          year = financialYearFromDate(record._normalizedDate);
        }
        return buildTimelineEvent(record, year, checkUnitIds, conflictIds);
      })
      .sort(function (a, b) {
        var dateCompare = b.isoDate.localeCompare(a.isoDate);
        if (dateCompare !== 0) return dateCompare;
        return b.id.localeCompare(a.id);
      });

    story.findings = buildFindings(data, cleaned, yearRows, loanConflicts);

    return story;
  }

  function buildTimelineEvent(record, year, checkUnitIds, conflictIds) {
    var title = record.form;
    var details = "";
    if (record.form === "Incorporation") {
      details = "Capital " + formatINR(record.capital_inr) +
        "; directors " + record.directors.join(" and ") + ".";
    } else if (record.form === "Accounts") {
      details = "Revenue " + formatINR(record._revenueINR) +
        "; profit " + formatProfit(record._profitINR) +
        (checkUnitIds[record.id] ? " (Check unit)" : "") + ".";
    } else if (record.form === "Annual return") {
      details = record.shareholders + " shareholders.";
    } else if (record.form === "Share allotment") {
      var price = record.shares ? record.raised_inr / record.shares : null;
      details = record.shares.toLocaleString("en-IN") + " shares; " +
        formatINR(record.raised_inr) + " raised (" +
        formatINR(price) + " per share).";
    } else if (record.form === "Loan registered" || record.form === "Loan repaid") {
      details = record.lender + "; " + formatINR(record.amount_inr);
    } else if (record.form === "Director left" || record.form === "Director joined") {
      details = record.name + ".";
    }
    return {
      id: record.id,
      isoDate: record._normalizedDate,
      displayDate: displayDate(record.filed),
      year: year,
    hasFinancialYear: record.financial_year !== null,
      title: title,
      details: details,
      conflict: !!conflictIds[record.id]
    };
  }

  function buildFindings(data, cleaned, yearRows, loanConflicts) {
    var accounts = cleaned.records.filter(function (record) {
      return record.form === "Accounts";
    });
    var units = Object.keys(UNIT_FACTORS).filter(function (unit) {
      return accounts.some(function (record) { return record.unit === unit; });
    });
    var unitEvidence = units.map(function (unit) {
      var match = accounts.filter(function (record) { return record.unit === unit; })[0];
      return match ? match.id : null;
    }).filter(Boolean);

    var mixedDates = cleaned.records.filter(function (record) {
      return /^\d{2}\/\d{2}\/\d{4}$/.test(record.filed);
    });
    var mixedDate = mixedDates[0] || null;

    var duplicate = cleaned.duplicates[0] || null;

    var revisedRow = yearRows.filter(function (row) {
      return row.canonical && row.canonical.note === "Revised";
    })[0] || null;
    var revisedHistoryIds = revisedRow ? revisedRow.history.map(function (record) {
      return record.id;
    }) : [];

    var checkUnitRows = yearRows.filter(function (row) {
      return row.checkUnit && row.canonical;
    });
    var checkUnitRow = checkUnitRows[0] || null;

    var loanConflict = loanConflicts[0] || null;

    var missingYears = yearRows.filter(function (row) {
      return row.noAccounts;
    }).map(function (row) { return "FY" + row.year; });

    var lateAccounts = cleaned.records.filter(function (record) {
      return record.form === "Accounts" && record.note !== "Revised";
    }).map(function (record) {
      var start = financialYearStart(record.financial_year);
      var deadlineIso = String(start + 1) + "-10-30";
      return {
        record: record,
        deadlineIso: deadlineIso,
        days: daysBetween(deadlineIso, record._normalizedDate)
      };
    }).filter(function (item) {
      return item.days > 0;
    });

    var annualReturns = cleaned.records.filter(function (record) {
      return record.form === "Annual return";
    });
    var annualReturnYears = annualReturns.map(function (record) {
      return "FY" + record.financial_year;
    }).sort(function (a, b) {
      return financialYearStart(a.slice(2)) - financialYearStart(b.slice(2));
    });

    var rawOrdered = true;
    for (var i = 1; i < data.filings.length; i += 1) {
      var previousDate = normalizeDate(data.filings[i - 1].filed);
      var currentDate = normalizeDate(data.filings[i].filed);
      if (currentDate < previousDate) rawOrdered = false;
    }

    return [
      {
        id: "DQ-01", severity: "warning", title: "Mixed units",
        seen: units.length > 1
          ? "Accounts use " + joinList(units, "and") + "."
          : "Accounts use only " + (units[0] || "one unit") + ".",
        matters: "Mixed units would make totals and comparisons misleading.",
        handled: units.length
          ? "Converted every account to exact INR using " +
            joinList(units.map(function (unit) {
              return westernNumber(UNIT_FACTORS[unit]);
            }), "or") + "."
          : "No accounts records were available for unit conversion.",
        evidence: unitEvidence.join(", ") || "No accounts filing"
      },
      {
        id: "DQ-02", severity: "info", title: "Mixed date format",
        seen: mixedDate
          ? mixedDate.id + " contains " + mixedDate.filed +
            " while the other records use YYYY-MM-DD."
          : "All records use the same date format.",
        matters: "Automatic Date parsing can misread DD/MM/YYYY.",
        handled: mixedDate
          ? (mixedDates.length === 1
            ? "Parsed DD/MM/YYYY manually and normalized it to " +
              mixedDate._normalizedDate + " for sorting."
            : "Parsed DD/MM/YYYY manually and normalized " +
              mixedDates.length + " records for sorting.")
          : "No extra date parsing was required.",
        evidence: mixedDates.map(function (record) {
          return record.id;
        }).join(", ") || "No mixed-date record"
      },
      {
        id: "DQ-03", severity: "warning", title: "Duplicate record",
        seen: duplicate
          ? duplicate.id + " appears twice and is identical after date normalization."
          : "No exact duplicate records were found after date normalization.",
        matters: duplicate && duplicate.financial_year
          ? "Counting both rows would duplicate the FY" +
            duplicate.financial_year + " account."
          : "Duplicate rows would make totals and counts misleading.",
        handled: duplicate
          ? "Collapsed " + (cleaned.duplicateCount === 1
            ? "one exact duplicate" : cleaned.duplicateCount + " exact duplicates") +
            " in the cleaned working list."
          : "Kept every record in the cleaned working list.",
        evidence: duplicate ? duplicate.id : "No duplicate filing"
      },
      {
        id: "DQ-04", severity: "warning", title: "Revised accounts",
        seen: revisedRow
          ? "FY" + revisedRow.year + " has original " +
            (revisedHistoryIds.join(", ") || "filing") +
            " and revised " + revisedRow.canonical.id + "."
          : "No revised accounts were found in this data.",
        matters: "Both figures differ, so one cannot be treated as main without reconciliation.",
        handled: revisedRow
          ? "Used " + revisedRow.canonical.id + " as canonical and kept " +
            (revisedHistoryIds.join(", ") || "earlier records") + " as history."
          : "Used the latest filing per year as canonical.",
        evidence: revisedRow
          ? revisedHistoryIds.concat([revisedRow.canonical.id]).join(", ")
          : "No revised filing"
      },
      {
        id: "DQ-05", severity: "warning",
        title: checkUnitRow
          ? "Suspicious FY" + checkUnitRow.year + " unit"
          : "Suspicious unit",
        seen: checkUnitRow
          ? checkUnitRow.canonical.id + " reports " +
            checkUnitRow.canonical.revenue + " revenue and " +
            checkUnitRow.canonical.profit + " profit in " +
            checkUnitRow.canonical.unit + " between much larger nearby years."
          : "No account record was flagged by the suspicious-unit rule.",
        matters: "The unit may be wrong and should not be silently treated as comparable.",
        handled: checkUnitRow
          ? "Kept it as filed and marked Check unit; leave YoY growth blank."
          : "No Check unit mark was required.",
        evidence: checkUnitRows.map(function (row) {
          return row.canonical.id;
        }).join(", ") || "No suspicious-unit filing"
      },
      {
        id: "DQ-06", severity: "warning", title: "Loan recovery / repayment date conflict",
        seen: loanConflict
          ? loanConflict.repaid.id + " reports repayment on " +
            displayDate(loanConflict.repaid.filed) + " before " +
            loanConflict.registered.id + " registration on " +
            displayDate(loanConflict.registered.filed) + "."
          : "No loan repayment was dated before its matching registration.",
        matters: "The filing dates conflict and could be misinterpreted.",
        handled: loanConflict
          ? "Kept both events, marked both Date conflict, and did not reorder or resolve the conflict."
          : "No loan date conflict needed to be kept.",
        evidence: loanConflict
          ? loanConflict.repaid.id + ", " + loanConflict.registered.id
          : "No conflicted loan filing"
      },
      {
        id: "DQ-07", severity: "info", title: "Missing accounts year",
        seen: missingYears.length
          ? "There are no accounts for " + joinList(missingYears, "or") + "."
          : "Accounts are present for every year in the displayed range.",
        matters: "Missing data must not be presented as zero or guessed.",
        handled: missingYears.length
          ? "Displayed a No accounts slot and left related growth blank."
          : "No missing-year placeholder was required.",
        evidence: missingYears.length ? "No accounts filing" : "All years have accounts"
      },
      {
        id: "DQ-08", severity: "warning", title: "Late filing",
        seen: lateAccounts.length
          ? lateAccounts.map(function (item) {
            return item.record.id + " was filed on " +
              displayDate(item.record.filed);
          }).join("; ") + "."
          : "No non-revised accounts filing crossed the assumed deadline.",
        matters: "It appears late under the stated assumption.",
        handled: lateAccounts.length
          ? lateAccounts.map(function (item) {
            return "Assumed a " + displayDate(item.deadlineIso) +
              " deadline and calculated " + item.days + " days late";
          }).join("; ") + "."
          : "Checked accounts filing dates against the stated deadline assumption.",
        evidence: lateAccounts.map(function (item) {
          return item.record.id;
        }).join(", ") || "No late filing"
      },
      {
        id: "DQ-09", severity: "info", title: "Annual returns missing for most years",
        seen: annualReturns.length
          ? "Annual returns are present for " + joinList(annualReturnYears, "and") + " only."
          : "No annual returns are present in this data.",
        matters: "Absence in the data is not evidence that no filing existed.",
        handled: "Use “not in this data” for missing annual-return years.",
        evidence: annualReturns.map(function (record) {
          return record.id;
        }).join(", ") || "No annual return filing"
      },
      {
        id: "DQ-10", severity: "info",
        title: "Records are " + (rawOrdered ? "in" : "not in") + " date order",
        seen: rawOrdered
          ? "The source array and IDs are chronological."
          : "The source array and IDs are not chronological.",
        matters: "Using source order would produce misleading timelines.",
        handled: "Sorted display records using normalized filing dates without changing raw records.",
        evidence: data.filings.length
          ? data.filings[0].id + "–" + data.filings[data.filings.length - 1].id
          : "No filings"
      }
    ];
  }

  function warningLink(findingId, label) {
    return '<a class="warning-link" href="#finding-' + findingId +
      '" aria-label="' + escapeHtml(label) + ', link to ' + findingId + '">' +
      "!" + escapeHtml(findingId) + "</a>";
  }

  function renderError(errors) {
    var app = document.getElementById("app");
    app.innerHTML =
      '<section class="error-card" aria-labelledby="error-title">' +
      '<h2 id="error-title">Data could not be validated</h2>' +
      '<p>The filing story could not be built safely. No numbers were guessed.</p>' +
      '<ul class="error-list">' +
      errors.map(function (error) { return "<li>" + escapeHtml(error) + "</li>"; }).join("") +
      "</ul></section>";
  }

  function renderEmpty() {
    var app = document.getElementById("app");
    app.innerHTML =
      '<section class="error-card" aria-labelledby="empty-title">' +
      '<h2 id="empty-title">No filings found</h2>' +
      '<p>The filings array is empty. There are no charts or derived metrics to show.</p>' +
      "</section>";
  }

  function renderSummary(story) {
    var cagrText = formatPercent(story.kpis.cagr);
    var kpis = story.kpis;
    return '<section id="summary" aria-labelledby="summary-title">' +
      '<h2 id="summary-title" class="summary-headline">' + escapeHtml(story.headline) + '</h2>' +
      '<ul class="takeaways">' +
      story.takeaways.map(function (item) {
        return '<li>' + escapeHtml(item) + "</li>";
      }).join("") +
      "</ul>" +
      '<div class="kpi-grid" aria-label="Latest key figures">' +
      kpiCard("Latest revenue", formatINR(kpis.revenue), kpis.year) +
      kpiCard("Latest profit", formatProfit(kpis.profit), kpis.year) +
      kpiCard("Profit margin", formatPercent(kpis.margin), kpis.year) +
      kpiCard("Revenue CAGR", cagrText,
        kpis.cagrStart && kpis.cagrEnd
          ? "FY" + kpis.cagrStart + " to FY" + kpis.cagrEnd
          : "—") +
      "</div></section>";
  }

  function kpiCard(label, value, year) {
    return '<article class="kpi-card"><span class="kpi-label">' +
      escapeHtml(label) + '</span><span class="kpi-value">' + escapeHtml(value) +
      '</span><span class="kpi-year">' + escapeHtml(year) + "</span></article>";
  }

  function renderRevenueChart(story) {
    var mainYears = story.years.slice(-10);
    var max = 1;
    mainYears.forEach(function (row) {
      if (row.revenue !== null) max = Math.max(max, Math.abs(row.revenue));
    });
    var columns = mainYears.map(function (row) {
      var label = "FY" + row.year;
      var height = row.revenue === null ? 0 :
        Math.max(2, (Math.abs(row.revenue) / max) * 100);
      var value = row.revenue === null
        ? '<span>—</span>'
        : '<span class="chart-value">' + escapeHtml(formatINR(row.revenue)) + "</span>";
      var bar;
      if (row.noAccounts) {
        bar = '<div class="bar-no-accounts" role="img" aria-label="No accounts for FY' +
          row.year + '"></div><span class="chart-label">No accounts</span>';
      } else {
        var checkClass = row.checkUnit ? " bar-check-unit" : "";
        var warning = row.checkUnit
          ? " " + warningLink("DQ-05", "FY" + row.year + " check unit")
          : "";
        bar = '<div class="bar' + checkClass + '" style="height:' + height +
          '%" role="img" aria-label="' + escapeHtml(label + ": " + formatINR(row.revenue)) +
          '"></div>' + warning +
          (row.checkUnit ? '<span class="chart-label">Check unit</span>' : "");
      }
      return '<div class="chart-column">' + value +
        '<div class="bar-area">' + bar + '</div>' +
        '<span class="chart-label">' + label +
        (row.canonical ? '<br><span class="filing-id">' + escapeHtml(row.canonical.id) + "</span>" : "") +
        "</span></div>";
    }).join("");
    return '<section id="revenue" aria-labelledby="revenue-title">' +
      '<h2 id="revenue-title">Revenue by financial year</h2>' +
      '<div class="chart-card"><div class="chart" role="img" aria-label="Revenue chart">' +
      columns + "</div></div></section>";
  }

  function renderProfitChart(story) {
    var mainYears = story.years.slice(-10);
    var max = 1;
    mainYears.forEach(function (row) {
      if (row.profit !== null) max = Math.max(max, Math.abs(row.profit));
    });
    var columns = mainYears.map(function (row) {
      var yearLabel = "FY" + row.year;
      var warning = row.checkUnit
        ? " " + warningLink("DQ-05", "FY" + row.year + " check unit")
        : "";
      var bar = "";
      var label = "";
      if (row.profit !== null) {
        var height = Math.max(2, (Math.abs(row.profit) / max) * 46);
        if (row.profit < 0) {
          bar = '<div class="profit-negative" style="height:' + height +
            '%" role="img" aria-label="' + escapeHtml(formatProfit(row.profit)) + '"></div>';
          label = '<span class="profit-label">' + escapeHtml(formatProfit(row.profit)) +
            "</span>";
        } else {
          bar = '<div class="profit-positive" style="height:' + height +
            '%" role="img" aria-label="' + escapeHtml(formatProfit(row.profit)) + '"></div>';
          label = '<span class="profit-label">' + escapeHtml(formatProfit(row.profit)) +
            "</span>";
        }
      } else {
        bar = '<div class="profit-empty"></div>';
        label = '<span class="profit-label">—</span>';
      }
      return '<div class="profit-column">' + bar + label +
        '<span class="profit-year">' + yearLabel +
        (row.canonical ? "<br>" + escapeHtml(row.canonical.id) : "") +
        warning + "</span></div>";
    }).join("");
    return '<section aria-labelledby="profit-title"><h2 id="profit-title">Profit and loss</h2>' +
      '<div class="chart-card"><div class="profit-grid" role="img" aria-label="Profit and loss chart">' +
      columns + "</div></div></section>";
  }

  function renderTable(story) {
    var mainYears = story.years.slice(-10);
    var tableRows = mainYears.map(function (row) {
      var revenue = row.revenue === null ? "—" : formatINR(row.revenue);
      var profit = row.profit === null ? "—" : formatProfit(row.profit);
      var margin = formatPercent(row.margin);
      var growth = row.growth === null ? "—" : formatPercent(row.growth);
      var ids = row.canonical ? row.canonical.id : "";
      var notes = [];
      if (row.noAccounts) notes.push("No accounts");
      if (row.checkUnit) notes.push("Check unit " + warningLink("DQ-05", "Check unit"));
      if (row.history && row.history.length) {
        notes.push("Revised: old " + row.history.map(function (record) {
          return escapeHtml(record.id);
        }).join(", "));
      }
      if (!notes.length) notes.push("—");
      var profitClass = row.profit !== null && row.profit < 0 ? "negative" : "positive";
      return "<tr><th scope=\"row\">FY" + row.year + "</th>" +
        "<td>" + escapeHtml(revenue) + "</td>" +
        '<td class="' + profitClass + '">' + escapeHtml(profit) + "</td>" +
        "<td>" + escapeHtml(margin) + "</td>" +
        "<td>" + escapeHtml(growth) + "</td>" +
        "<td>" + escapeHtml(ids) + "</td>" +
        "<td>" + notes.join("<br>") + "</td></tr>";
    }).join("");

    var cards = mainYears.map(function (row) {
      var note = row.noAccounts ? "No accounts" : (row.checkUnit ? "Check unit " +
        warningLink("DQ-05", "Check unit") : "—");
      var ids = row.canonical ? row.canonical.id : "—";
      return '<article class="year-card"><h3>FY' + row.year + '</h3><dl>' +
        "<dt>Revenue</dt><dd>" + escapeHtml(row.revenue === null ? "—" : formatINR(row.revenue)) + "</dd>" +
        "<dt>Profit/loss</dt><dd>" + escapeHtml(row.profit === null ? "—" : formatProfit(row.profit)) + "</dd>" +
        "<dt>Margin</dt><dd>" + escapeHtml(formatPercent(row.margin)) + "</dd>" +
        "<dt>Growth</dt><dd>" + escapeHtml(row.growth === null ? "—" : formatPercent(row.growth)) + "</dd>" +
        "<dt>Source IDs</dt><dd>" + escapeHtml(ids) + "</dd>" +
        "<dt>Notes</dt><dd>" + note + "</dd></dl></article>";
    }).join("");

    return '<section aria-labelledby="table-title"><h2 id="table-title">Year-by-year table</h2>' +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th scope=\"col\">Financial year</th><th scope=\"col\">Revenue</th>" +
      "<th scope=\"col\">Profit/loss</th><th scope=\"col\">Margin</th>" +
      "<th scope=\"col\">Revenue growth</th><th scope=\"col\">Source IDs</th>" +
      "<th scope=\"col\">Notes</th></tr></thead><tbody>" + tableRows +
      "</tbody></table></div><div class=\"year-cards\">" + cards + "</div></section>";
  }

  function renderTimeline(story) {
    var capped = story.timeline.length > 20;
    var visible = capped ? story.timeline.slice(0, 20) : story.timeline;
    function itemHtml(event) {
      var conflict = event.conflict
        ? ' <span class="status-link">Date conflict</span>' +
          warningLink("DQ-06", "Loan date conflict")
        : "";
      var dateLabel = event.hasFinancialYear
        ? "FY" + event.year + " · " + escapeHtml(event.displayDate)
        : "Filed on " + escapeHtml(event.displayDate) + " · FY" + event.year;
      return '<li class="timeline-item"><span class="timeline-date">' +
        dateLabel +
        "</span><strong>" + escapeHtml(event.title) + "</strong>" +
        conflict + '<p>' + escapeHtml(event.details) +
        ' <span class="filing-id">' + escapeHtml(event.id) + "</span></p></li>";
    }
    var html =
      '<section id="timeline" aria-labelledby="timeline-title">' +
      '<h2 id="timeline-title">Company timeline</h2>' +
      '<ol class="timeline" id="timeline-visible">' +
      visible.map(itemHtml).join("") +
      "</ol>";
    if (capped) {
      html += '<ol class="timeline" id="timeline-extra" hidden>' +
        story.timeline.slice(20).map(itemHtml).join("") +
        "</ol>" +
        '<button class="toggle-button" type="button" id="timeline-toggle" aria-expanded="false">' +
        "Show all</button>";
    }
    return html + "</section>";
  }

  function renderDataNotes(story) {
    var warnings = story.findings.filter(function (finding) {
      return finding.severity === "warning";
    }).length;
    var cards = story.findings.map(function (finding) {
      return '<article class="note-card" id="finding-' + finding.id +
        '" data-severity="' + finding.severity + '">' +
        '<div class="finding-meta"><span>' + finding.id + "</span>" +
        '<span class="severity-' + finding.severity + '">' +
        (finding.severity === "warning" ? "Warning" : "Info") +
        "</span><h3>" + escapeHtml(finding.title) + "</h3></div>" +
        "<dl><dt>What we saw</dt><dd>" + escapeHtml(finding.seen) +
        "</dd><dt>Why it matters</dt><dd>" + escapeHtml(finding.matters) +
        "</dd><dt>How we handled it</dt><dd>" + escapeHtml(finding.handled) +
        "</dd></dl><p class=\"evidence\">Evidence filing IDs: " +
        escapeHtml(finding.evidence) + "</p></article>";
    }).join("");
    return '<section id="data-notes" aria-labelledby="data-notes-title">' +
      '<h2 id="data-notes-title">Data notes</h2>' +
      '<p>' + story.findings.length + " findings: " + warnings +
      " warnings, " + (story.findings.length - warnings) + " info.</p>" +
      '<div class="finding-filters" aria-label="Filter findings">' +
      '<button class="filter-button" type="button" data-filter="all" aria-pressed="true">All</button>' +
      '<button class="filter-button" type="button" data-filter="warning" aria-pressed="false">Warnings</button>' +
      '<button class="filter-button" type="button" data-filter="info" aria-pressed="false">Info</button>' +
      "</div><div class=\"notes-grid\" id=\"findings-grid\">" + cards +
      "</div></section>";
  }

  function attachInteractions() {
    var timelineToggle = document.getElementById("timeline-toggle");
    if (timelineToggle) {
      timelineToggle.addEventListener("click", function () {
        var extra = document.getElementById("timeline-extra");
        var open = timelineToggle.getAttribute("aria-expanded") === "true";
        extra.hidden = open;
        timelineToggle.setAttribute("aria-expanded", String(!open));
        timelineToggle.textContent = open ? "Show all" : "Show less";
      });
    }

    document.querySelectorAll(".filter-button").forEach(function (button) {
      button.addEventListener("click", function () {
        var filter = button.getAttribute("data-filter");
        document.querySelectorAll(".filter-button").forEach(function (other) {
          other.setAttribute("aria-pressed", String(other === button));
        });
        document.querySelectorAll(".note-card").forEach(function (card) {
          card.hidden = filter !== "all" && card.getAttribute("data-severity") !== filter;
        });
      });
    });
  }

  function applySourceText(data) {
    if (data && typeof data.company === "string") {
      var heading = document.querySelector(".site-header h1");
      if (heading) heading.textContent = data.company;
    }
    if (data && typeof data.note === "string") {
      var disclaimer = document.querySelector(".site-header .disclaimer");
      if (disclaimer) disclaimer.textContent = data.note;
    }
  }

  function render(story) {
    var app = document.getElementById("app");
    var firstYear = story.years.length ? story.years[0].year : "";
    var lastYear = story.years.length ? story.years[story.years.length - 1].year : "";
    if (firstYear && lastYear) {
      document.body.setAttribute("data-year-range",
        financialYearStart(firstYear) + " to " +
        (financialYearStart(lastYear) + 1));
    }
    app.innerHTML =
      renderSummary(story) +
      '<div class="charts-grid">' +
      renderRevenueChart(story) +
      renderProfitChart(story) +
      "</div>" +
      renderTable(story) +
      renderTimeline(story) +
      renderDataNotes(story);
    attachInteractions();
  }

  function main() {
    var data = window.FILINGS_DATA;
    if (!data) {
      renderError(["FILINGS_DATA is missing. data.js may not have loaded."]);
      return;
    }
    applySourceText(data);
    if (!Array.isArray(data.filings)) {
      renderError(["Missing filings array: the root data must contain filings[]."]);
      return;
    }
    if (data.filings.length === 0) {
      renderEmpty();
      return;
    }
    var story = buildStory(data);
    if (story.errors.length) {
      renderError(story.errors);
      return;
    }
    render(story);
  }

  main();
})();
