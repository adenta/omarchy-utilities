function parse(raw, kind) {
  var payload = JSON.parse(raw)
  if (payload.type !== "a(udu)" || !Array.isArray(payload.data) || !Array.isArray(payload.data[0]))
    throw new Error("Invalid UPower history response")
  return payload.data[0].filter(function(row) {
    return Array.isArray(row) && (row.length === 3 || row.length === 4) &&
      typeof row[0] === "number" && isFinite(row[0]) && row[0] > 0 &&
      typeof row[1] === "number" && isFinite(row[1]) && row[1] >= 0 && (kind === "rate" || row[1] <= 100) &&
      Number.isInteger(row[2]) && row[2] >= 0 && row[2] <= 6
  }).map(function(row) {
    return { time: row[0], value: row[1], state: row[2], breakBefore: row[3] === true }
  }).sort(function(a, b) { return a.time - b.time })
}

// Only discharge is system draw. Charging rate measures energy entering the
// battery, and must not be shown as the laptop's consumption. Also break across
// sleep/missing samples rather than drawing a fictitious plateau.
function powerSegments(points, start, end, interval) {
  var maxGap = 2 * (interval || 60)
  var result = [], segment = [], previous = null
  points.forEach(function(point) {
    if (point.breakBefore || point.state !== 2 || (previous && point.time - previous.time > maxGap)) {
      if (segment.length) result.push(segment)
      segment = []
    }
    if (point.state === 2 && point.time >= start && point.time <= end) segment.push(point)
    previous = point
  })
  if (segment.length) result.push(segment)
  return result
}

function quantile(sorted, p) {
  if (!sorted.length) return 0
  if (sorted.length === 1) return sorted[0]
  var index = p * (sorted.length - 1)
  var lower = Math.floor(index)
  var upper = Math.ceil(index)
  if (lower === upper) return sorted[lower]
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower)
}

function powerValues(groups) {
  var values = []
  groups.forEach(function(group) {
    group.forEach(function(point) { values.push(point.value) })
  })
  values.sort(function(a, b) { return a - b })
  return values
}

// Compute an outlier-resistant Y-axis ceiling so brief spikes (e.g. 40 W) do not
// flatten a typical ~5 W cluster, while sustained heavy workloads still expand
// the scale naturally.
function powerCeiling(groups) {
  var values = powerValues(groups)
  if (!values.length) return 10

  var limit = values[values.length - 1]
  if (values.length >= 4) {
    var q1 = quantile(values, 0.25)
    var median = quantile(values, 0.5)
    var q3 = quantile(values, 0.75)
    var fence = Math.max(q3 + 1.5 * (q3 - q1), median * 2, 10)
    var inlierMax = 0
    var hasInlier = false
    for (var i = 0; i < values.length; i++) {
      if (values[i] <= fence) {
        inlierMax = values[i]
        hasInlier = true
      } else {
        break
      }
    }
    if (hasInlier) limit = inlierMax
  }

  return Math.max(10, Math.ceil((limit * 1.1) / 5) * 5)
}

function powerOutliers(groups, ceiling) {
  var count = 0
  var max = 0
  groups.forEach(function(group) {
    group.forEach(function(point) {
      if (point.value > ceiling) {
        count += 1
        if (point.value > max) max = point.value
      }
    })
  })
  return { count: count, max: max }
}

function nearPower(groups, time, interval) {
  var point = nearest(groups, time)
  return point && Math.abs(point.time - time) <= (interval || 60) ? point : null
}

function segments(points, start, end) {
  var result = [], segment = []
  points.forEach(function(point) {
    if (point.state === 0) {
      if (segment.length) result.push(segment)
      segment = []
    } else if (point.time >= start && point.time <= end) {
      segment.push(point)
    }
  })
  if (segment.length) result.push(segment)
  return result
}

function nearest(groups, time) {
  var best = null
  groups.forEach(function(group) {
    group.forEach(function(point) {
      if (!best || Math.abs(point.time - time) < Math.abs(best.time - time)) best = point
    })
  })
  return best
}

function stateLabel(state) {
  return ["Unknown", "Charging", "Discharging", "Empty", "Fully charged", "Pending charge", "Pending discharge"][state] || "Unknown"
}
