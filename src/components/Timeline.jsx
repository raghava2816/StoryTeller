import React, { useState } from 'react';

function parseRaisedInr(summary) {
  const match = /raising ₹([\d,]+(?:\.\d+)?)\s*(Cr|L)?/i.exec(summary || '');
  if (!match) return null;
  const num = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(num)) return null;
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'cr') return num * 1e7;
  if (unit === 'l') return num * 1e5;
  return num;
}

function formatGroupedAmount(amountInr) {
  if (Math.abs(amountInr) >= 1e7) {
    const cr = Math.round((amountInr / 1e7) * 100) / 100;
    return `₹${cr} Cr`;
  }
  return `₹${Math.round(amountInr).toLocaleString('en-IN')}`;
}

function formatGroupLabel(form, items) {
  const count = items.length;
  if (form === 'Share allotment') {
    const amounts = items.map((e) => parseRaisedInr(e.summary));
    if (amounts.every((a) => a !== null)) {
      const total = amounts.reduce((sum, a) => sum + a, 0);
      return `${count} share allotments, ${formatGroupedAmount(total)} raised`;
    }
    return `${count} share allotments`;
  }
  if (form === 'Loan registered') return `${count} loans registered`;
  if (form === 'Loan repaid') return `${count} loans repaid`;
  if (form === 'Director joined') return `${count} directors joined`;
  if (form === 'Director left') return `${count} directors stepped down`;
  if (form === 'Annual return') return `${count} annual returns`;
  return `${count} ${form.toLowerCase()} filings`;
}

function groupYearEvents(events) {
  const byForm = new Map();
  for (const evt of events) {
    if (evt.form === 'Accounts' || evt.form === 'Incorporation') continue;
    const list = byForm.get(evt.form) || [];
    list.push(evt);
    byForm.set(evt.form, list);
  }

  const emittedForms = new Set();
  const entries = [];

  for (const evt of events) {
    const groupItems = byForm.get(evt.form);
    if (!groupItems || groupItems.length <= 1) {
      entries.push({ kind: 'single', key: `${evt.id}-${evt.filed}`, event: evt });
      continue;
    }
    if (emittedForms.has(evt.form)) continue;
    emittedForms.add(evt.form);
    entries.push({
      kind: 'group',
      key: `group-${evt.form}`,
      form: evt.form,
      label: formatGroupLabel(evt.form, groupItems),
      events: groupItems,
      hasAnomaly: groupItems.some((e) => e.dateAnomaly),
    });
  }

  return entries;
}

export default function Timeline({ years }) {
  const [showAll, setShowAll] = useState(false);
  const [expandedMap, setExpandedMap] = useState({});
  const [expandedGroups, setExpandedGroups] = useState({});

  const orderedYears = [...years].reverse();
  const latestFy = orderedYears[0]?.fy ?? null;
  const visibleYears = showAll ? orderedYears : orderedYears.slice(0, 5);
  const hiddenCount = Math.max(0, orderedYears.length - 5);

  const toggleYear = (fy) => {
    setExpandedMap((prev) => {
      const current = prev[fy] ?? (fy === latestFy);
      return { ...prev, [fy]: !current };
    });
  };

  const toggleGroup = (groupKey) => {
    setExpandedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  return (
    <section className="card" aria-labelledby="timeline-heading">
      <div className="section-header">
        <div>
          <h2 id="timeline-heading" className="section-title">
            Year-by-Year Timeline
          </h2>
          <p className="section-subtitle">
            {showAll || hiddenCount === 0
              ? `Showing all ${orderedYears.length} financial years, newest first.`
              : `Showing latest 5 of ${orderedYears.length} financial years.`}
          </p>
        </div>
      </div>

      <div className="timeline-list">
        {visibleYears.map((yr) => {
          const isExpanded = expandedMap[yr.fy] ?? (yr.fy === latestFy);
          const isCollapsed = !isExpanded;
          const groupedEvents = groupYearEvents(yr.events);

          return (
            <article key={yr.fy} className="timeline-year">
              <button
                type="button"
                className="year-toggle"
                aria-expanded={isExpanded}
                onClick={() => toggleYear(yr.fy)}
              >
                <div className="year-toggle-left">
                  <span className="year-label">{yr.displayLabel}</span>
                  {yr.isPartYear && (
                    <span className="badge badge-neutral">Part year</span>
                  )}
                  {yr.isRevised && (
                    <span className="badge badge-info">Revised</span>
                  )}
                  {yr.isUnitAssumed && (
                    <span className="badge badge-warn">Assumed unit</span>
                  )}
                </div>

                <div className="year-toggle-right">
                  {yr.hasAccounts ? (
                    <span className="year-fig">
                      Rev ₹{yr.revenueCr} Cr · Profit ₹{yr.profitCr} Cr
                    </span>
                  ) : (
                    <span className="year-fig-muted">No accounts in data</span>
                  )}
                  <span className="chevron" aria-hidden="true">
                    {isCollapsed ? '▸' : '▾'}
                  </span>
                </div>
              </button>

              {isExpanded && (
                <div className="year-body">
                  {yr.hasAccounts ? (
                    <div className="year-meta-grid">
                      <div>
                        <span className="meta-label">Accounts ({yr.accountsId}):</span>{' '}
                        Revenue ₹{yr.revenueCr} Cr, Profit ₹{yr.profitCr} Cr{' '}
                        <span className="meta-orig">
                          (reported as {yr.originalRevenue} {yr.originalUnit} /{' '}
                          {yr.originalProfit} {yr.originalUnit})
                        </span>
                      </div>
                      {yr.growthPct !== null && (
                        <div>
                          <span className="meta-label">YoY Revenue Change:</span>{' '}
                          {yr.growthPct > 0 ? '+' : ''}
                          {yr.growthPct.toFixed(1)}%
                        </div>
                      )}
                      {yr.growthSkippedPartYear && (
                        <div className="meta-muted">
                          YoY growth not headlined because the prior year was a part year.
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="meta-muted">
                      Accounts: not in this data for {yr.displayLabel}.
                    </p>
                  )}

                  <div className="annual-return-line">
                    <span className="meta-label">Annual return:</span>{' '}
                    {yr.annualReturn.present
                      ? `Filed (${yr.annualReturn.id}, ${yr.annualReturn.shareholders ?? '—'} shareholders)`
                      : yr.annualReturn.label}
                  </div>

                  {yr.partYearReason && (
                    <p className="meta-muted">{yr.partYearReason}.</p>
                  )}

                  {groupedEvents.length > 0 ? (
                    <ul className="event-list">
                      {groupedEvents.map((entry) => {
                        if (entry.kind === 'group') {
                          const groupKey = `${yr.fy}-${entry.key}`;
                          const isGroupOpen = Boolean(expandedGroups[groupKey]);
                          return (
                            <li
                              key={groupKey}
                              className={`event-item event-group ${entry.hasAnomaly ? 'event-anomaly' : ''}`}
                            >
                              <button
                                type="button"
                                className="event-group-toggle"
                                aria-expanded={isGroupOpen}
                                onClick={() => toggleGroup(groupKey)}
                              >
                                <span className="event-group-label">{entry.label}</span>
                                <span className="event-group-action">
                                  {isGroupOpen ? 'Hide ▾' : 'View all ▸'}
                                </span>
                              </button>
                              {isGroupOpen && (
                                <ul className="event-sublist">
                                  {entry.events.map((evt) => (
                                    <li
                                      key={`${evt.id}-${evt.filed}`}
                                      className={`event-subitem ${evt.dateAnomaly ? 'event-anomaly' : ''}`}
                                    >
                                      <span className="event-date">{evt.filedFormatted}</span>
                                      <span className="event-text">
                                        <span className="event-id">{evt.id}</span> · {evt.summary}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </li>
                          );
                        }

                        const evt = entry.event;
                        const isActiveAccounts = evt.form === 'Accounts' && !evt.isSuperseded;
                        const eventText = isActiveAccounts
                          ? yr.isRevised
                            ? 'Revised accounts filed'
                            : 'Accounts filed'
                          : evt.summary;

                        return (
                          <li
                            key={entry.key}
                            className={`event-item ${
                              evt.dateAnomaly ? 'event-anomaly' : ''
                            } ${evt.isSuperseded ? 'event-superseded' : ''}`}
                          >
                            <span className="event-date">{evt.filedFormatted}</span>
                            <span className="event-text">
                              <span className="event-id">{evt.id}</span> · {eventText}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="meta-muted">No filings recorded in {yr.displayLabel}.</p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {hiddenCount > 0 && (
        <div className="show-all-wrap">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setShowAll((prev) => !prev)}
          >
            {showAll
              ? 'Show latest 5 years only'
              : `Show all years (${orderedYears.length})`}
          </button>
        </div>
      )}
    </section>
  );
}
