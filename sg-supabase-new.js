/* =====================================================================
 * sg-supabase.js — Supabase transport for SMART Goals (data store only)
 * ---------------------------------------------------------------------
 * Drop-in replacement for the Google Apps Script transport. It exposes a
 * single entry point, window.SG_SUPA.call(action, payload), that speaks the
 * EXACT same action set and returns the EXACT same data shapes as Code.gs.
 * Because smartgoal.js funnels every read/write/batch through api(), nothing
 * else in the app changes: the durable outbox, snapshot, retry banner and
 * ALL permission rules (which live in the frontend) keep working untouched.
 *
 * LOAD ORDER (in index.html, BEFORE smartgoal.js):
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 *   <script src="sg-supabase.js"></script>
 *   <script src="smartgoal.js"></script>
 * ===================================================================== */
(function () {
  "use strict";

  // -------- FILL THESE IN (Settings > API in your Supabase project) --------
  var SB_URL  = 'https://muonwruwhcusohzlqitn.supabase.co';
  var SB_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im11b253cnV3aGN1c29oemxxaXRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU5MjIwNDgsImV4cCI6MjEwMTQ5ODA0OH0.BHhDKkH6EzMI1kzr8odze7guTa3eckJZFRfzUg3P24E';  // public anon key (safe in browser)
  // ------------------------------------------------------------------------

  if (!window.supabase || !window.supabase.createClient) {
    console.error('[SG_SUPA] supabase-js not loaded. Add the CDN <script> before sg-supabase.js');
    return;
  }
  var sb = window.supabase.createClient(SB_URL, SB_ANON, { auth: { persistSession: false } });

  // ---- helpers: match GAS num_ coercion exactly ----
  function sgNum0(v) { if (v === '' || v == null) return 0; var n = Number(v); return isNaN(n) ? 0 : n; }
  function sgScoreOrNull(v) { if (v === '' || v == null) return null; var n = Number(v); return isNaN(n) ? null : n; } // unscored → NULL; entered (incl 0) → number
  function sgNumOrEmpty(v) { return (v == null) ? '' : (v === '' ? '' : Number(v)); }
  function sgUid() {
    // matches GAS style: id_ + 12 hex chars
    var s = '';
    if (window.crypto && crypto.getRandomValues) {
      var a = new Uint8Array(6); crypto.getRandomValues(a);
      for (var i = 0; i < a.length; i++) s += ('0' + a[i].toString(16)).slice(-2);
    } else { s = Math.random().toString(16).slice(2, 14); }
    return 'id_' + s.slice(0, 12);
  }
  function sgThrow(error) { if (error) throw new Error(error.message || String(error)); }

  // The new columns (hp_goals.target, hp_review_items.quality) come from sql/ho-plan-new-measures.sql.
  // Until that has been run they are neither read nor written, so everything else keeps working.
  var FEATURES = { measures: false, sla: false, goalMeasures: false };   // sla: hp_review_items.sla, from sql/ho-plan-new-sla.sql
  // goalMeasures: the hp_measures table and hp_reviews.measures, from sql/ho-plan-new-goal-measures.sql.
  function sgProbeGoalMeasures() {
    return sb.from('hp_reviews').select('measures').limit(1).then(function (r) { return !r.error; }, function () { return false; });
  }
  function sgProbeMeasures() {
    return Promise.all([
      sb.from('hp_goals').select('target').limit(1),
      sb.from('hp_review_items').select('quality').limit(1)
    ]).then(function (r) { return !r[0].error && !r[1].error; }, function () { return false; });
  }

  function sgProbeSla() {
    return sb.from('hp_review_items').select('sla').limit(1).then(function (r) { return !r.error; }, function () { return false; });
  }

  var LIST_TABLE = { dept: 'hp_depts', goalName: 'hp_goal_names', category: 'hp_categories' };

  // ================= READ: getAll =================
  // Supabase caps a single select at 1000 rows (PostgREST max-rows). Fetch every
  // table in fixed-size pages via .range() and stitch them together, ordered by a
  // stable key so pages never overlap or skip a row. A page shorter than PAGE_SIZE
  // means we've reached the end. This is transport-only: getAll still returns the
  // exact same complete object, so smartgoal.js and the UI are unchanged.
  var PAGE_SIZE = 1000;
  function sgSelectAll(table, orderCol) {
    var all = [];
    function fetchPage(from) {
      return sb.from(table).select('*').order(orderCol, { ascending: true })
        .range(from, from + PAGE_SIZE - 1)
        .then(function (r) {
          sgThrow(r.error);
          var rows = r.data || [];
          all = all.concat(rows);
          // full page => there may be more; short page => done.
          if (rows.length === PAGE_SIZE) return fetchPage(from + PAGE_SIZE);
          return all;
        });
    }
    return fetchPage(0);
  }

  function sgGetAll() {
    // Tables run in parallel; each large one pages internally by its stable key.
    return Promise.all([
      sgSelectAll('hp_depts', 'name'),
      sgSelectAll('hp_goal_names', 'name'),
      sgSelectAll('hp_categories', 'name'),
      sgSelectAll('hp_admins', 'id'),
      sgSelectAll('hp_goals', 'id'),
      sgSelectAll('hp_tasks', 'id'),
      sgSelectAll('hp_reviews', 'id'),
      sgSelectAll('hp_review_items', 'pk'),
      sgProbeMeasures(),
      sgProbeSla(),
      sgProbeGoalMeasures(),
      // before the SQL has been run the table does not exist: read it as "no measures" instead of failing the whole load
      sgSelectAll('hp_measures', 'id').then(null, function () { return null; })
    ]).then(function (res) {
      FEATURES.measures = !!res[8];
      FEATURES.sla = !!res[9];
      FEATURES.goalMeasures = !!res[10] && res[11] !== null;
      var measures = res[11] || [];
      var depts = res[0] || [], goalNames = res[1] || [], cats = res[2] || [];
      var admins = res[3] || [];
      var goals = res[4] || [], tasks = res[5] || [];
      var reviews = res[6] || [], items = res[7] || [];

      var itemsByReview = {};
      items.forEach(function (it) {
        var rid = String(it.review_id);
        (itemsByReview[rid] || (itemsByReview[rid] = [])).push({
          goalItemId: it.goal_item_id, goal: it.goal, weightage: sgNum0(it.weightage),
          description: it.description || '', cat: it.cat, particulars: it.particulars,
          maxScore: sgNum0(it.max_score), target: it.target, actual: it.actual,
          remark: it.remark,
          quality: it.quality || '',
          sla: it.sla || '',
          memberScore: (it.member_score == null ? null : Number(it.member_score)),
          mgrScore: (it.mgr_score == null ? null : Number(it.mgr_score))
        });
      });

      return {
        features: { measures: FEATURES.measures, sla: FEATURES.sla, goalMeasures: FEATURES.goalMeasures },
        measures: measures.map(function (m) {
          return { id: String(m.id || ''), year: m.year || '', dept: m.dept || '', member: m.member || '',
                   goal: m.goal || '', name: m.name || '', maxScore: sgNum0(m.max_score), sort: sgNum0(m.sort) };
        }),
        settings: {
          depts: depts.map(function (r) { return r.name; }).filter(String),
          goalNames: goalNames.map(function (r) { return r.name; }).filter(String),
          categories: cats.map(function (r) { return r.name; }).filter(String),
          members: [],   // people come from Employees, not from this database
          admins: admins.map(function (a) {
            var email = a.email || '';
            return { id: String(a.id || email), name: email, email: email };
          }).filter(function (a) { return a.email; })
        },
        goals: goals.map(function (g) {
          return { id: String(g.id || ''), year: g.year || '', dept: g.dept || '', member: g.member || '',
                   goal: g.goal || '', weightage: sgNum0(g.weightage), description: g.description || '',
                   cat: g.cat || '', particulars: g.particulars || '', maxScore: sgNum0(g.max_score),
                   target: (g.target == null || g.target === '') ? '' : Number(g.target),
                   // Success Measures (SMART Goal level). Left undefined when the column
                   // does not exist yet, so saves keep working before the migration.
                   successMeasures: (g.success_measures == null ? undefined : g.success_measures) };
        }),
        tasks: tasks.map(function (t) {
          return { id: String(t.id || ''), year: t.year || '', month: t.month || '', week: t.week || '',
                   dept: t.dept || '', member: t.member || '', goal: t.goal || '', cat: t.cat || '',
                   subcat: t.subcat || '', action: t.action || '', planned: t.planned || '',
                   plannedItems: sgNumOrEmpty(t.planned_items), est: sgNum0(t.est),
                   tgtDate: t.tgt_date || '', compDate: t.comp_date || '', actualHrs: sgNum0(t.actual_hrs),
                   actualItems: sgNumOrEmpty(t.actual_items), status: t.status || '', deviation: t.deviation || '',
                   helpNeeded: t.help_needed || '', revisedTgtDate: t.revised_tgt_date || '',
                   managerComment: t.manager_comment || '', managerGrade: t.manager_grade || '', createdAt: t.created_at || '', updatedAt: t.updated_at || '' };
        }),
        reviews: reviews.map(function (r) {
          return { id: String(r.id || ''), year: r.year || '', month: r.month || '', dept: r.dept || '',
                   member: r.member || '', reviewer: r.reviewer || '', date: r.date || '',
                   remarks: r.remarks || '', sheetBLink: r.sheet_b_link || '', helpNeeded: r.help_needed || '', areasOfImprovement: r.areas_of_improvement || '',
                   measures: sgReviewMeasures(r.measures),
                   items: itemsByReview[String(r.id)] || [] };
        })
      };
    });
  }

  // A review's measures as saved (jsonb), cleaned: an achieved that was never filled in stays null.
  function sgReviewMeasures(v) {
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    if (!Array.isArray(v)) return [];
    return v.filter(function (m) { return m && typeof m === 'object'; }).map(function (m) {
      return { measureId: String(m.measureId || ''), goal: String(m.goal || ''), name: String(m.name || ''),
               maxScore: sgNum0(m.maxScore), achieved: sgScoreOrNull(m.achieved) };
    });
  }

  // ================= WRITES =================
  function ensureListValue(table, name) {
    if (!name) return Promise.resolve();
    return sb.from(table).upsert({ name: name }, { onConflict: 'name', ignoreDuplicates: true })
      .then(function (r) { /* duplicate is fine */ return null; });
  }

  function sgAddListItem(p) {
    var table = LIST_TABLE[p.type]; if (!table) throw new Error('Unknown list type: ' + p.type);
    return ensureListValue(table, p.value).then(function () { return { type: p.type, value: p.value }; });
  }
  function sgRemoveListItem(p) {
    var table = LIST_TABLE[p.type]; if (!table) throw new Error('Unknown list type: ' + p.type);
    return sb.from(table).delete().eq('name', p.value).then(function (r) { sgThrow(r.error); return { type: p.type, value: p.value }; });
  }

  function sgSaveAdmin(a) {
    if (!a.id) a.id = sgUid();
    return sb.from('hp_admins').upsert({ id: a.id, email: a.email || '' }, { onConflict: 'id' })
      .then(function (r) { sgThrow(r.error); return { admin: a }; });
  }
  function sgRemoveAdmin(p) {
    return sb.from('hp_admins').delete().eq('id', p.id).then(function (r) { sgThrow(r.error); return { id: p.id }; });
  }

  function sgSaveGoal(g) {
    if (!g.id) g.id = sgUid();
    var row = { id: g.id, year: g.year || '', dept: g.dept || '', member: g.member || '',
                goal: g.goal || '', weightage: (g.weightage === '' || g.weightage == null) ? 0 : Number(g.weightage),
                description: g.description || '', cat: g.cat || '', particulars: g.particulars || '',
                max_score: (g.maxScore === '' || g.maxScore == null) ? 0 : Number(g.maxScore) };
    // Only send success_measures when the goal carries it (needs the goals.success_measures column).
    if (g.successMeasures !== undefined) row.success_measures = g.successMeasures || '';
    // The target needs the hp_goals.target column (sql/ho-plan-new-measures.sql).
    if (FEATURES.measures) row.target = (g.target === '' || g.target == null || isNaN(Number(g.target))) ? null : Number(g.target);
    // mirror GAS side-effect: register new goal name + category (idempotent)
    return Promise.all([
      g.goal ? ensureListValue('hp_goal_names', g.goal) : null,
      g.cat ? ensureListValue('hp_categories', g.cat) : null
    ]).then(function () {
      return sb.from('hp_goals').upsert(row, { onConflict: 'id' });
    }).then(function (r) { sgThrow(r.error); return { goal: g }; });
  }
  function sgDeleteGoal(p) {
    return sb.from('hp_goals').delete().eq('id', p.id).then(function (r) { sgThrow(r.error); return { id: p.id }; });
  }

  function sgSaveTask(t) {
    if (!t.id) t.id = sgUid();
    var row = { id: t.id, year: t.year || '', month: t.month || '', week: t.week || '',
                dept: t.dept || '', member: t.member || '', goal: t.goal || '', cat: t.cat || '',
                subcat: t.subcat || '', action: t.action || '', planned: t.planned || '',
                planned_items: (t.plannedItems === '' || t.plannedItems == null) ? null : Number(t.plannedItems),
                est: (t.est === '' || t.est == null) ? 0 : Number(t.est),
                tgt_date: t.tgtDate || '', comp_date: t.compDate || '',
                actual_hrs: (t.actualHrs === '' || t.actualHrs == null) ? 0 : Number(t.actualHrs),
                actual_items: (t.actualItems === '' || t.actualItems == null) ? null : Number(t.actualItems),
                status: t.status || '', deviation: t.deviation || '',
                help_needed: t.helpNeeded || '', revised_tgt_date: t.revisedTgtDate || '',
                manager_comment: t.managerComment || '', manager_grade: t.managerGrade || '' };
    return (t.cat ? ensureListValue('hp_categories', t.cat) : Promise.resolve())
      .then(function () { return sb.from('hp_tasks').upsert(row, { onConflict: 'id' }); })
      .then(function (r) { sgThrow(r.error); return { task: t }; });
  }
  function sgDeleteTask(p) {
    return sb.from('hp_tasks').delete().eq('id', p.id).then(function (r) { sgThrow(r.error); return { id: p.id }; });
  }

  function sgSaveReview(r) {
    if (!r.id) r.id = sgUid();
    var header = { id: r.id, year: r.year || '', month: r.month || '', dept: r.dept || '',
                   member: r.member || '', reviewer: r.reviewer || '', date: r.date || '',
                   remarks: r.remarks || '', sheet_b_link: r.sheetBLink || '', help_needed: r.helpNeeded || '', areas_of_improvement: r.areasOfImprovement || '' };
    // The measures column needs sql/ho-plan-new-goal-measures.sql. Only sent when the caller carries them.
    if (FEATURES.goalMeasures && Array.isArray(r.measures)) {
      header.measures = r.measures.map(function (m) {
        return { measureId: String(m.measureId || ''), goal: String(m.goal || ''), name: String(m.name || ''),
                 maxScore: sgNum0(m.maxScore), achieved: sgScoreOrNull(m.achieved) };
      });
    }
    return sb.from('hp_reviews').upsert(header, { onConflict: 'id' }).then(function (res) {
      sgThrow(res.error);
      // DATA-SAFETY: only touch items when the caller actually sent an items array.
      // Header-only save (r.items == null) leaves existing scored items intact.
      if (r.items == null) return { review: r };
      var rows = (r.items || []).map(function (it) {
        var row = { review_id: r.id, goal_item_id: it.goalItemId || '', goal: it.goal || '',
                 weightage: sgNum0(it.weightage), description: it.description || '', cat: it.cat || '',
                 particulars: it.particulars || '',
                 max_score: (it.maxScore == null || it.maxScore === '') ? 0 : Number(it.maxScore),
                 target: it.target || '', actual: it.actual || '', remark: it.remark || '',
                 member_score: sgScoreOrNull(it.memberScore), mgr_score: sgScoreOrNull(it.mgrScore) };
        if (FEATURES.measures) row.quality = (it.quality === 'A' || it.quality === 'B' || it.quality === 'C' || it.quality === 'D') ? it.quality : null;
        if (FEATURES.sla) row.sla = (it.sla === 'Yes' || it.sla === 'No') ? it.sla : null;
        return row;
      });
      return sb.from('hp_review_items').delete().eq('review_id', r.id).then(function (d) {
        sgThrow(d.error);
        if (!rows.length) return { review: r };
        return sb.from('hp_review_items').insert(rows).then(function (ins) { sgThrow(ins.error); return { review: r }; });
      });
    });
  }
  function sgDeleteReview(p) {
    // ON DELETE CASCADE removes review_items automatically.
    return sb.from('hp_reviews').delete().eq('id', p.id).then(function (r) { sgThrow(r.error); return { id: p.id }; });
  }

  // A goal's measures (hp_measures, from sql/ho-plan-new-goal-measures.sql).
  function sgSaveMeasure(m) {
    if (!FEATURES.goalMeasures) return Promise.reject(new Error('Run sql/ho-plan-new-goal-measures.sql in Supabase first.'));
    if (!m.id) m.id = sgUid();
    var row = { id: m.id, year: m.year || '', dept: m.dept || '', member: m.member || '', goal: m.goal || '',
                name: m.name || '', max_score: sgNum0(m.maxScore), sort: Math.round(sgNum0(m.sort)) };
    return sb.from('hp_measures').upsert(row, { onConflict: 'id' }).then(function (r) { sgThrow(r.error); return { measure: m }; });
  }
  function sgDeleteMeasure(p) {
    if (!FEATURES.goalMeasures) return Promise.reject(new Error('Run sql/ho-plan-new-goal-measures.sql in Supabase first.'));
    return sb.from('hp_measures').delete().eq('id', p.id).then(function (r) { sgThrow(r.error); return { id: p.id }; });
  }

  // ================= BATCH (mirrors saveBatch_) =================
  var HANDLERS = {
    saveMeasure: sgSaveMeasure, deleteMeasure: sgDeleteMeasure,
    getAll: function () { return sgGetAll(); },
    addListItem: sgAddListItem, removeListItem: sgRemoveListItem,
    saveAdmin: sgSaveAdmin, removeAdmin: sgRemoveAdmin,
    saveGoal: sgSaveGoal, deleteGoal: sgDeleteGoal,
    saveTask: sgSaveTask, deleteTask: sgDeleteTask,
    saveReview: sgSaveReview, deleteReview: sgDeleteReview
  };

  function sgSaveBatch(p) {
    var ops = (p && p.ops) || [];
    // Sequential so ordering matches GAS; each op gets its own ok/error slot.
    var results = [];
    return ops.reduce(function (chain, op) {
      return chain.then(function () {
        op = op || {};
        if (!op.action || op.action === 'getAll' || op.action === 'saveBatch') {
          results.push({ ok: false, error: 'skipped: ' + op.action }); return;
        }
        var h = HANDLERS[op.action];
        if (!h) { results.push({ ok: false, error: 'Unknown action: ' + op.action }); return; }
        return Promise.resolve(h(op.payload || {}))
          .then(function (data) { results.push({ ok: true, data: data }); })
          .catch(function (e) { results.push({ ok: false, error: e && e.message ? e.message : String(e) }); });
      });
    }, Promise.resolve()).then(function () { return { results: results }; });
  }

  // ================= public entry =================
  // Resolves to `data` (already unwrapped) or rejects with an Error, exactly
  // like the promise smartgoal.js's api() expects after it unwraps res.data.
  function sgCall(action, payload) {
    if (action === 'saveBatch') return sgSaveBatch(payload);
    var h = HANDLERS[action];
    if (!h) return Promise.reject(new Error('Unknown action: ' + action));
    try { return Promise.resolve(h(payload || {})); }
    catch (e) { return Promise.reject(e); }
  }

  window.SG_SUPA = { call: sgCall, _client: sb, features: FEATURES };
})();