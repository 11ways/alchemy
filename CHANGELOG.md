## 1.4.9 (WIP)

* Persist the executor's return value on the `System.TaskHistory` row (new `result` Mixed field, saved in `Task#start`'s terminal bookkeeping): without it a task run that wrote NOTHING was indistinguishable from one that did everything - the run record only said `done`. A non-cloneable result degrades to an explanatory string instead of breaking the history save
* Fix `GroupValue#rebuildSubGroup` replaying UNTOUCHED generated defaults as explicit values, wiping every `usePlugin()` option (1.4.8 regression): since the `addSetting`/`createGroup` retro-add materialises the value tree when a plugin's settings file registers its definitions, the replay step overwrote the plugin's `default_settings` (e.g. the media plugin's `fontawesome_pro` URL fell back to the free icon font). The replay now only re-applies EXPLICITLY-set values (config overrides, `setSetting`, DB edits) via the new `GroupValue#getExplicitValues()`, mirroring `rebuildLeaf`'s `has_default_value` guard
* Fix `GroupValue#rebuildLeaf` DROPPING an object config value on an object-TYPE leaf setting: when a config file / early `setSetting` supplies a nested object for a setting whose real (later-declared) definition is an object-holding LEAF (`type: 'object'`/`mixed`/`schema`), the orphan loader groupifies it, and rebuildLeaf then rejected the group-value on a leaf as malformed and discarded it (warning `"...is a leaf but received a group override value; ignoring it"`). This silently broke any app storing a credentials blob that way (Arcana's `google.credentials`, killing its Gmail + Calendar integrations). Such a value is now RECOVERED by collapsing the group back to a plain object via `toObject()`; a genuine SCALAR leaf receiving an object is still dropped
* Don't keep the entire `Conduit` of a page in memory when no websocket connection is made for its scene: every request without cookies (bots, uptime checks) kept its rendered page for as long as its session
* Let the `Publishable` behaviour compare with the start of the current minute, so the query's cached result can be used again: each find of published documents had the exact time in it, and thus its own cached result


## 1.4.8 (2026-07-07)

* Fix `DocumentList#push` throwing "Cannot set property length ... which has only a getter": `length` is getter-only since 1.1.0, so every length-writing Array mutator broke while read-only Array methods kept working. Push now appends to `records` and mirrors the index
* Implement the remaining `DocumentList` Array mutators too: `pop`, `shift`, `unshift` and `splice` (all previously threw the same getter-only-length error). Mutators resync the own numeric index properties (entries are exposed via `Object.assign` in initData, so shrinking/shifting must delete stale indexes) and growth keeps the `available >= length` invariant without touching a paginated datasource total on shrink
* Fix the `default` of settings defined AFTER `loadSettings()` (i.e. every app-defined setting) silently never reaching `alchemy.settings`: `createGroup` retro-added late groups into the generated value tree, but `addSetting` never retro-added the setting's default value. Config-file and DB values masked this
* AI devmode `/_dev/inspect` now accepts multiline and multi-STATEMENT input: expression form is tried first (its value is the result), a syntax error falls back to statement form (which must `return` its own result). Newlines around the expression also stop a trailing `//` comment from eating the wrapper
* Fix `DocumentList` inherited `sort`/`reverse` silently desyncing the own index properties from `records`: they did not throw (no length write) but only reordered the indexes, so iteration/toDry/toHawkejs/clone all served the pre-sort order. Both now operate on `records` and resync
* Fix `DocumentList#concat` treating the list as a single element (`list.concat(x)` returned `[list, x]`): the class is not `Array.isArray`, so it now declares `Symbol.isConcatSpreadable`
* Fix `Base.getClientClass()` always returning the SERVER class: a truthy `indexOf` check made every server class take the "already client-side" early return, and the `'.Alchemy.'` replacement never matched a namespace (they carry no leading dot)
* Fix the server `DocumentList#clone()` losing `available` (a paginated clone under-reported its total to e.g. the paginate component) and downcasting subclasses to the base class
* Fix `DocumentList#findNextBatch` - dead since the Criteria refactor (it guarded on a `query_options` property nothing ever set, so it ALWAYS errored). Rewritten against Criteria: pages forward via `page + 1` or `skip + limit`, returns a Pledge, still accepts a callback
* Fix values applied BEFORE their setting's definition exists staying poisoned forever: such an "orphan" leaf sits on an ad-hoc type-less/action-less definition, so its value was never cast (a config `'false'` stayed a truthy string) and its action never fired - not even for later DB edits, which reuse the orphan instance. `createGroup` now rebuilds an orphan sub-tree in place (so the live value registers in `weak_values` and later retro-adds can reach it), `addSetting` rebinds orphan leaves to the real definition (re-casting the value), and the `settings.reconcile` stage heals leaf orphans too (it previously only healed groups)
* Fix `Group#get` stripping the leading path piece for ANY group instead of only the root: a child setting named after its (non-root) parent group could never be created ("already exists") nor reached
* Fix `alchemy.setSetting()` not refreshing the `alchemy.settings` snapshot between the settings stage and `alchemy.started` - writes in that window (routes stage, plugin boot) were invisible in `alchemy.settings` until an unrelated refresh
* Array-type settings now actually cast: a scalar value is wrapped in an array and every element is cast to the `array_type` (previously `array_type` was only used by the editor schema)
* Boolean settings now cast the string `'0'` to `false` (env-var-sourced `"0"` config values were truthy)
* Callable setting defaults are resolved by calling them (mirroring Schema fields' `getDefault()` semantics) - the function object itself no longer leaks through as the value

Compat note for 1.4.7: the beforeSave double-fire fix also moved the surviving `beforeSave` invocation AFTER schema validation. A model whose `beforeSave` populates a field checked by a validation rule (e.g. `not_empty`) now fails validation - populate such fields in `beforeValidate` instead.

## 1.4.7 (2026-07-06)

* Fix every `beforeSave` hook (model methods AND behaviours) running TWICE per save: a 1.4.0 refactor made `saveRecord` issue the mapped `beforeSave` data event on top of the canonical post-validation one in `createRecord`/`updateRecord` - and the duplicate call dropped the `creating` argument, sending behaviours like Sluggable down the wrong path. `saveRecord` emits the plain `saving` event again, and the canonical call now passes `creating`
* Fix `Model#createDocument()` silently dropping every populated `$record` association entry when re-wrapping an existing Document: `save()` of a parent with attached children never reached the associated documents at all
* Fix the associated-save cascade stamping the foreign key on the LIST object of a plural association (a no-op): new children of a populated hasMany were created WITHOUT their parent's foreign key, and every unchanged populated child was re-saved as a side effect. Children are now checked & stamped individually
* Fix the server `Document.unDry` reading `$_attributes` where `toDry` stores `$attributes` (and never restoring `$hold`): a dry/undry round-trip silently dropped the original_record and with it the document's entire dirty state. Also stop `setDataRecord` re-snapshotting the original_record over a restored one
* Fix `Model#eachRecord()` writing its pagination condition into the CALLER's conditions object (and clobbering any caller condition on the primary key from page 2 on): the condition is now AND-ed in on a copy
* Fix `Model#remove()` event handling: behaviour `beforeRemove`/`afterRemove` hooks were never invoked (only the model method), `.on('removed')` listeners went dead when 1.4.0 renamed the emitted event, and `has_remove_events` ignored behaviours entirely. The legacy `removed` event is emitted again alongside `afterRemove`
* Fix the client `Document#save()` writing `create: true` into the caller's shared options object: a reused options object forced CREATE semantics onto the next, unrelated save
* `Model.hasServerAction()` returns false instead of throwing when hawkejs (or its scene) isn't ready: it gets called from idle callbacks where the throw was uncaught and left pledges unsettled
* Guard all sessionStorage access in the document cache-refresh path: property access alone throws with blocked cookies, and writes can throw in private browsing - either aborted `unDry` mid-revive
* Fix the AQL parser dropping all but the LAST parenthesized sibling group: `(a = 1) and (b = 2)` compiled to just `b = 2`, silently widening user filters. Closed groups now fold into their parent immediately
* Fix `select('OwnModel.field')`: a dead `this.model` check in `Select#parse` made the own-model prefix create a bogus association, rejecting the whole find at compile time
* Fix the `or(value)`/`and(value)` shorthand dropping the association of the active expression: `where('Boss.name').equals(a).or(b)` compiled its second branch against the ROOT `name` field
* Fix `applyConditions` regex handling: a string `$regex` was RegExp-ESCAPED (turning every pattern into a literal-text match), and a `{$options, $regex}` object threw when key order put `$options` first
* Fix `FieldExpression#normalizeAssociationValues` (the association-condition fallback for datasources without join support): the association conditions were passed as an unrecognized find option (querying the WHOLE associated collection) and the resulting rows were read with the wrong shape (every foreign key came back `undefined`)
* Apply the field selection on the mongo aggregate path: any `select()` combined with an association-forced `$lookup` silently returned FULL documents
* Fix the Criteria async iterator clobbering a pre-set `skip` (always starting at 0) and iterating straight past a pre-set `limit`
* Fix HABTM condition casting: the save-path cast wrapped scalars in arrays, so `equals(id)`/`in([ids])` compiled to exact-array matches that never hit a multi-element field. Conditions now use mongo's containment semantics
* Fix `store_units` date fields dropping the conversion of every chained condition after the first: `.gte(a).lte(b)` compiled to `{$gte: <number>, $lte: <Date>}` and matched nothing
* Fix `Task#stop()` on a paused task being a permanent deadlock: the executor was parked on the pause pledge (which only `resume()` settles), so it could never observe the stop - and the task's cron schedule stopped repeating for the process lifetime. Also make `has_stopped` reflect a REQUESTED stop, since that property is what executors poll and nothing else ever exposed `need_stop` to them
* Fix `syncDataWithServer()` never settling (and leaking an unhandled rejection) when a drain errored: `Function.parallel` ignores an async task's returned promise, so a throw meant `next` was never called. Per-record replay failures now leave the record queued for the next attempt
* Fix a primitive translation value on a translatable+array field being iterated character by character on the document-setter path (`{en: 'foo'}` stored as `{en: ['f','o','o']}`) - the same 1.4.6 bug, on the other conversion side
* `Mongo#connect()` returns a rejected pledge instead of THROWING synchronously while a connection error is cached: connect() is evaluated eagerly as a waterfall argument, so the sync throw bypassed rejection handlers - a Fallback datasource stopped serving cached reads for the whole retry window
* Fix IndexedDB reads sorting in the wrong direction: the sort compiler passes an ARRAY of [path, direction] pairs, but the IDB result sorter consumed it as a {path: direction} map - ascending came back descending and multi-key directions shifted one key over
* Fix IndexedDB reads dropping the `available` count (paginated UIs got `undefined` totals when served from the offline cache)
* Evict rejected pledges from the IDB collection cache and the Fallback connect cache (both were plain memoizes): one transient IndexedDB error kept that table - or the whole datasource - broken for the session lifetime
* Cache what the remote actually SAVED after a successful online save, not the request payload: the server-bumped `updated` (and any server-side hook mutations) never reached the offline cache, so every later freshness comparison used a stale timestamp
* Implement `Fallback#_remove()`: fallback-datasource models could never delete anything (the inherited base `_remove` rejects unconditionally). Deletes go to the lower datasource and purge the cached upper copy best-effort
* Reject an offline-queued save when the lower datasource refused it with a VALIDATION error: it was indistinguishable from being offline, so the save resolved successfully and the doomed record was silently replayed forever
* Stop `storeInUpperDatasource` and `Remote#update` from mutating the caller's save-options object (`extraneous`/`create` leaked into unrelated saves)
* Reject a read combining `only_local` and `only_remote` with a clear error instead of a stack overflow (empty waterfall)
* Include the target datasource in the criteria checksum: a Fallback datasource reads the same criteria against both its sub-datasources, and the shared query cache could serve the LOWER's result for an upper (raw cache) read - resurrecting the unqueued-offline-save bug on server-side fallbacks with query caching
* Fix the criteria compiler attaching a nested `$or`/`$and` as a SIBLING of the other keys in a multi-key condition object: inside an `$or` branch, `{a: 1, $or: [...]}` compiled to `a OR ...` instead of `a AND (...)`, so a bounded range query silently matched an entire collection (Mimir's per-day statistics recompute fetched all 310k activities per day and OOM'd a 4GB heap). Such objects now compile via the equivalent single-key `{$and: [{a: 1}, {$or: [...]}]}`
* Fix the NoSQL compiler unwrapping a nested group's compiled `{$and: [...]}` and rewrapping it with the PARENT entry's operator: a single-item group collapses to its item, so an `$or` entry could receive AND-ed conditions and flip them to `$or` - `a AND b` became `a OR b`. The unwrap now only happens when the result gets rewrapped as `$and` again
* Make the offline-sync replay conflict-safe: `getRecordsToBeSavedRemotely()` now checks the remote version of every queued record first (via the new `only_remote` criteria option, which reads the lower datasource authoritatively instead of falling back to the cache). A remote updated AFTER the queued edit wins: the stale local copy is dropped and the remote version adopted into the cache (`Fallback#adoptRemoteVersion`) - a flag left behind by an old session can no longer overwrite newer server data. An unreachable remote defers the replay
* Fix `Document#informDatasource()` WIPING the pending-save flag whenever it re-cached a revived record: it read `_$needs_remote_save` off the Document (where `toApp` never put it), so merely READING an offline-edited record silently unqueued its save. It now consults the raw cached row (new `Fallback#getUpperVersion`) and preserves both the flag and the original local-save time - re-stamping "now" would have made stale edits beat newer remote versions in conflict resolution
* Carry the `_$` offline-cache bookkeeping fields through `Datasource#toApp` on the server too (they were browser-only), so the sync machinery behaves identically in server-side tests and in the browser

## 1.4.6 (2026-07-04)

* Fix the criteria compiler silently dropping conditions when one field carries multiple "object-reassigning" operators: `equals`/`in`/`contains`/`isNull` REPLACED the condition object a previous item had accumulated (so `where('x').gte(3).in([...])` lost the `gte` bound), and the same `field_entry` reference was pushed once per item, duplicating the last condition. Each item now compiles to its own entry, combined through the surrounding `$and`
* Fix `Model#save()` mutating the shared options object in its multi-document loop: the FIRST document's newness set `options.create` for every following document, so `save([new_doc, existing_doc])` tried to re-CREATE the existing document (duplicate key error) - and the flag leaked into the caller's reused options object
* Fix a stored `[null]` entry in an array field making the whole record unreadable: one null sub-schema entry (with associations) rejected the ENTIRE `find()`. Array-field entry loops now honor the documented `_toApp`/`_toDatasource` "no nullish entries" contract on both the read and write side, and `Field#getValue()` returns `[]` instead of `[null]` for a null array value (the source of those junk entries)
* Fix `Task#start()` terminal state: nothing ever set the STOPPED status (`has_stopped` stayed false forever), finished tasks were never removed from the shared `running` array (a pure memory leak for every cron run), the running pledge never settled on stop/error, and a failure before initialization (e.g. a transient DB error on the history-document save) left `waitUntilInitialized()` pending forever - which wedged the task schedule permanently
* Fix `Task.execute()` silently discarding its callback (it was passed as `start()`'s ignored second argument) and throwing when called without a callback for an unknown task name
* Fix `Migration#processRecords()` hanging the migration forever when the record handler throws (the rejection never reached the iterator's `next`), and propagate the completion error instead of discarding it
* Don't mark a COMPLETED migration as failed when saving its `ended` stamp fails: the success save now lives outside the try/catch that records migration errors (a failure there used to block all future migrations with a bogus error record)
* Fix `Model#eachRecord()` crashing on `result.length` instead of propagating a failed find
* Fix `Stage#_addTask()`'s late-add path installing a status pledge that nothing ever resolved: adding a task to an already-started type made `_launch` hang forever (e.g. a `SputnikShim.before()` on a running stage stalling the whole boot)
* Fix a failing stage task leaving the stage "started but never ended": pre/main/post task failures now reject the stage pledge (so `afterStages()` waiters and dependent stages see the error) instead of only surfacing to `_launch`'s caller - and the fire-and-forget parent `refreshStatus()` call no longer produces an unhandled rejection
* Fallback datasource: a rejected lower (remote) read no longer rejects the whole query - it falls through to the upper (local cache) read, so being offline serves cached data instead of failing every find
* Fallback datasource: `getRecordsToSync()` now unwraps the `{items, available}` shape `Datasource#read` returns since 1.4.2 - offline saves never synced because the consumer iterated the wrapper object
* Fallback datasource: an offline save no longer runs `toApp` on already-app-format data (the local store's result was converted twice, corrupting any field whose app and datasource formats differ), and when BOTH the remote and local save fail the actual save error is surfaced instead of a misleading "Unable to convert data: no data given"
* `Document#save()` keeps fields that were edited while the save was in flight instead of silently reverting them to the response, and marks them changed so a follow-up save persists them. Fields mutated by save hooks are excluded from that detection (they match the save result), so a normal save still ends clean
* Fix `Datasource#toApp`'s entity cache serving projection-truncated records: the cache keyed on (model, id) only, but the same record can appear with different per-alias `$project`ions in one read - a fully-populated alias could receive the truncated version cached by another alias. The key now includes the entry's field names
* Fix the mongo datasource permanently caching a rejected collection pledge: one failed connect at boot kept that table broken for the process lifetime, bypassing `connect()`'s own retry logic
* Only translate actual WRITE errors (duplicate key, document validation) into validation Violations in the mongo `_create`: matching on any `err.code` also reclassified infrastructure errors (auth failure, stepdown, shutdown) as user-input problems
* Evict a rejected read from the model's query cache instead of replaying the error for the full cache TTL
* Fix the Sluggable behaviour skipping a record's own available slug: the duplicate-check loop left the PREVIOUS iteration's found item in place when the found record was the record being saved, forcing an unnecessary counter bump
* Fix the Publishable behaviour hiding records whose `publish_date` is stored as an explicit `null`: the "no publish date" branch used `$exists: false`, which does not match a present-but-null field - it now uses the `isEmpty` compiler
* Harden the Revision behaviour: the original-data weakmap entry (keyed on the possibly-shared options object) is now cleared on a failed lookup and consumed in `afterSave`, so one document's old data can no longer be diffed against ANOTHER document saved with the same options object; lookup errors are registered instead of silently skipping the revision
* Fix `getDocumentClass()` caching under the wrong key (short class name instead of the full model name): namespaced models never hit the cache, and a root model sharing a namespaced model's base name (e.g. `Task` vs `System.Task`) could receive the wrong document class
* Fix two 1.4.0-refactor leftovers in `SchemaField` that crashed with a ReferenceError/TypeError instead of resolving: `getSubSchemaFromModel()` called `resolveSchemaPath()` with its pre-1.4.0 signature (and an undeclared `path` variable), and the partial-save recovery path passed a plain record where `getSubSchema()` expects an operational context. Also `auditRecord()` still called `datasource.read()` with its pre-1.4.0 signature, breaking alternate-index audits
* Fix `translatableToDatasource()` iterating a primitive value character-by-character (storing `{"0":"f","1":"o","2":"o"}` for `'foo'`): it now wraps primitives in the default prefix like its read twin does
* Fix `checkAndInformDatasource()` returning a pledge that never settled on the no-op paths, a misordered null guard in `toApp`'s field loop, an unguarded `options` access in `setDataRecord()`, an out-of-scope variable in a `SchemaField` warning, and remove a debug leftover (`bla: 1`) from every dried Field
* Stop persisting meta fields (like `AssociationAlias`) in `Datasource#toDatasource()`: loading a document whose sub-schema has associations attaches the populated alias (a full Document wrapper: `$options`, `$record`, even the model instance) to each entry at runtime, and the save path wrote that straight into the datasource. Besides bloating every record with a sub-schema `belongsTo`, a self-referencing object graph inside the wrapper made saves die with "Cannot convert circular structure to BSON" (this took down Arcana's live purchase-invoice sync). The `toApp` path already skipped meta fields; the save path now mirrors it
* Fix `saveRecord()` saving every associated `$record` entry through the LAST association's model: the deferred save tasks shared one closure variable, so a document whose `$record` held multiple populated aliases at save time (e.g. a `beforeSave` hook calling `populate()`) created empty records in the wrong collection. Each entry now saves through its own association's model
* Skip re-saving populated association documents that have no changes: saving a parent no longer re-saves (and bumps `updated` on) every alias document a hook happened to populate. Deliberate tradeoff: an UNCHANGED existing Document attached as a `hasOne` alias no longer gets its foreign key stamped by the parent's save cascade - set the child's foreign key (or modify the child) explicitly in that case
* Only stamp the association foreign key onto an associated entry when the parent actually has a value for it: an `_id: undefined` entry made behaviours that look up the existing record (like Sluggable) throw "Invalid pk given"

## 1.4.5 (2026-07-03)

* Don't warn about uncaught rejections when the error was already delivered via callback: `issueEvent()` reports a failing event method through BOTH the `next` callback and its returned pledge, so callers passing a callback (like `issueDataEvent`) discarded that pledge and every handled model-hook error (a `beforeSave` throw, a validation refusal) still logged a spurious "Uncaught Pledge error" with a full stack trace. When `next` is given, the pledge now sets `warn_uncaught_errors: false`
* Only long-cache template responses for the current app version: unversioned or stale-versioned `/hawkejs/templates` requests got the same 1h `cache-control` as versioned ones, so browsers could serve an old template for up to an hour after a deploy. Such requests now get `no-cache`; only `?v=<current app_version>` responses are cacheable
* Apply the same fix to `Model#eachRecord()`: errors are delivered via both the callback and the returned pledge, so callers passing a callback (like `Migration#processRecords()`) got a spurious "Uncaught Pledge error" log for errors they already handled
* Await the revision insert in the Revision behaviour's `afterSave`: it was fire-and-forget, so a `revert()` (or any read of the revision model) right after a save could miss the newest revision, and insert errors were silently swallowed
* Remove an unreachable `auditRecord()` call in the client-side `saveRecord()` (dead since a 2023 refactor; the server-side call site is still live)
* Pin the test MongoDB version to 7.0.14 so `mongo-unit` no longer downloads a binary that needs OpenSSL 1.1
* Bump the `puppeteer` devDependency to v24: v21's `@puppeteer/browsers` pulled a `yargs` that cannot be required on modern Node, which made every browser test fail with "puppeteer is required"
* Refresh the lockfile via `npm audit fix` (52 -> 21 advisories, the critical one gone; the rest live in dev-only tooling like codecov/nyc/socket.io test pins)
* Make `BrowserHelper#load()` fall back to a working system Chrome/Chromium when puppeteer's own bundled download is broken or incomplete: `puppeteer.launch()` would otherwise hang until its connect-timeout instead of failing fast, since a bad binary can still pass a bare `--version` check
* Bump the declared `protoblast` dependency to `~0.9.9` and `hawkejs` to `~2.4.3`

## 1.4.4 (2026-06-28)

* Fix `addIndex` silently never creating indexes: `Mongo#_ensureIndex` used the removed callback form of `collection()`, so `createIndex` never ran (and reconcile conflicting indexes, mongo error 85/86, by dropping and recreating from the schema)
* Make that index reconciliation converge on a single boot: it now identifies the conflicting index by name or key (not by parsing the error message) and loops until the create succeeds, so a drifted index no longer logs transient `Error ensuring index` lines across boots
* Add a `--migrate` startup flag that applies pending migrations (`app/migrations/`) without starting the HTTP server, then exits
* Raise the remote datasource's default request timeout from 3.5s to 15s (still overridable via `max_timeout`), since 3.5s was too aggressive for an internet round-trip to a hosted instance
* Fix `Document#hasChanged()` falsely reporting cast/normalized fields as changed on every load (re-saving them): it now compares the datasource form, and skips computed fields and fields declaring `track_changes: false`

## 1.4.3 (2026-06-24)

* Reconcile orphaned setting groups at boot: a config-file override (default/env/local.js) of a setting group whose definition is registered later (an app's `bootstrap.js`, or a plugin) used to leave an ad-hoc, action-less value node with its sub-groups missing - breaking nested values and the group's leaf actions. A new `settings.reconcile` stage now rebuilds any such node from its real definition (silently preserving the overridden values) before the database values are applied and before actions fire, so apps are robust no matter where they define their settings
* Add `Setting.GroupValue#rebuildSubGroup` and `#reconcileOrphanGroups`, and route `Plugin#loadSettingDefinitions` through the shared `rebuildSubGroup` (one implementation of the orphan-fix instead of plugin-only bespoke code)
* `Setting.GroupValue#forceValueInstanceAtPath` now creates missing intermediate group values instead of throwing on an undefined parent
* Don't swallow real `app/config/routes.js` errors in the `routes.app_routes` stage - only a genuinely missing file warns, any other error is rethrown
* Fix `Fallback#storeInUpperDatasource` caching the raw app-side record instead of the datasource-converted one: it ran `toDatasource()` but never set the result back on the context, so the upper datasource's `_create`/`_update` stored the original working values. A class-typed field (e.g. a custom field that resolves to a class instance) was then structured-cloned by IndexedDB into a plain, prototype-less object, which threw when revived on the next read from the offline cache. Now sets the converted data on the context before storing, matching the normal `create()`/`update()` flow
* Fix `PaginateComponent#find` storing an empty `PageInfo` object and only mutating it afterwards: the renderer's internal store now snapshots/transforms the value on set, so the later `PageInfo[name] = entry` mutation never reached the view and `Pagination.show()` rendered nothing but inactive arrows. Now populates the entry first and stores `PageInfo` once

## 1.4.2 (2026-05-28)

* Record task failures on the history document (`had_error`, `error_message`, `error_stack`) and always close out `ended_at` / `is_running` via `finally{}`, so failed runs stop looking identical to forever-running ones
* Fix `Datasource#read` cache pledge leaking on failure - subsequent identical queries no longer hang on a never-resolving cache
* Fix wrong context passed to `lower.read()` in `Fallback#read` and rewrite stale callback-style `getRecordsToSync` to the modern context-based API
* Fix wrong arg shape passed to `Swift.waterfall` in `Datasource#update`
* Fix `Model.getField` reading the first character of a dotted path instead of the first segment (`'Project.title'` produced alias `'P'`)
* Null-guard `conduit.rewriteRequestRouteParam` in `Model.checkPathValue`
* Fix `Document#toHawkejs` writing `$record` onto the source document instead of the clone result, so the client-side clone never carried the back-reference
* Declare the loop `key` variable in `Router#getPrefix` - it was leaking to the global scope
* Declare the loop `paramName` variable in `Connection.fill` - it was leaking to the global scope
* Fix `Time` field constructor infinite recursion (`Time.call` → `Time.super.call`)
* Fix dead-branch type check in `Schema#addIndex` order parsing (was checking `typeof number` then comparing to `'asc'`/`'desc'` strings)
* Fix `File.getMimetype` leaving its pledge unresolved when mmmagic isn't loaded - now falls back to `guessMimetypeFromPath`
* Fix `Postponement#putInQueue` off-by-one (double-subtracted one from `QUEUE.push()`)
* Add Task / Controller-Conduit / Criteria / Model / Document / Field / Router / Datasource test coverage
* `TestHarness` now forces the `wiredTiger` storage engine for mongo-unit (its `ephemeralForTest` default was removed in MongoDB 6.0), accepts `mongo_unit_options` (e.g. `version`, `dbpath`), and gracefully shuts the mongod down before the signal-kill
* `TestHarness` refuses to start the server when `use_mongo_unit` is set but no mongo URI is available, instead of silently falling back to whatever default datasource is configured (which could be a real database)
* `System.TaskHistory` gains `getStatus()`, `getDuration()` and `findRecent({type, status, since, limit, offset})` helpers
* Bump dev dependencies for Node 26 compatibility (`mongo-unit` ^3.4.0, `mocha` ^11.7.5)

## 1.4.1 (2026-02-03)

* Support nested populate via dot notation (e.g., `populate('Project.Client')`) - falls back to N+1 when `$lookup` can't handle nested associations
* Add test harness
* `die()` will exit the process with code 1 instead of 0
* Plugin load failures will not stop Alchemy from starting
* `die()` will now wait 1 synchronous second before exiting
* Fix SettingValue » GroupValue conversion in settings system
* Make `Conduit#serveFile()` actually call the `options.onError` callback when an error occurs
* Add `ImportStreamParser` class, deduplicating logic in both alchemy.js and model.js
* Add `Alchemy#addModuleSearchPath(path)` method to add custom module search paths
* Fix SCSS custom importer failing on certain relative paths
* MongoDB Connection failures are now retried after 5 seconds (configurable via `options.retry_delay`)
* Change how `addIndex` ensures compound indexes

## 1.4.0 (2026-01-21)

* Add permission checks to Linkup routes
* Improve Task service
* Add monitor action for viewing live task progress to SystemTaskHistory model
* Add entity deduplication cache for `toApp` processing to avoid duplicate work
* Fix `$elemMatch` comparison function (uninitialized loop, undefined return)
* Fix undefined `callback` reference in MongoDB read error handler
* Use `Set` for `allowed_find_options` for O(1) lookups
* Add `$lookup` optimization for `criteria.populate()` to avoid N+1 queries
* Add `$facet` optimization to combine count and data queries into single aggregation
* Add unit tests for `$lookup` and `$facet` optimizations
* Fix ProjectVersion test (invalid self-referential condition)
* Add `global_variable` option to settings
* Array values in settings should be treated as leaf values, not groups
* Add `is_array` option to settings
* Add `--ai-devmode` flag to allow AIs to work on Alchemy projects more easily
* Add proper error handling and logging for empty catch blocks in NoSQL datasource and FieldConfig
* Enable previously skipped tests for model name prefixes in sort and default values in compose
* Replace console.log/error/warn with proper log.* calls in server-only files
* Add `distinctProblem` warnings to deprecated methods: `getMimetype`, `downloadFile`, `List`, `overrideResponseUrl`, `getSubschema`, `getFindOptions`
* Fix internal code to use non-deprecated methods (use `setResponseUrl` internally instead of `overrideResponseUrl`)
* Support `index: true` and `index: {options}` in field options for non-unique indexes
* Add duplicate slug detection in Sluggable behaviour - manually provided duplicate slugs are now regenerated from the source field
* Support self-referencing associations (like Person→Parent→Grandparent) with `recursive(n)` option - previously blocked at depth > 1
* Fix nested OR/AND groups with association conditions in criteria - pipeline stages were incorrectly placed inside `$or`/`$and` expressions instead of being hoisted and matched separately
* Fix Syncable broken instance after WebSocket disconnect - instances are now properly invalidated and reconnection is attempted automatically
* Add `destroyed` property and `close` event to ClientLinkup for proper disconnect detection
* Fix `Syncable#emitPropertyChange()` and `#watchProperty()` to use `this.state[property]` instead of `this[property]` for consistency with non-getter properties
* Add comprehensive unit tests for Syncable class
* Fix `Conduit#error()` crashing on WebSocket connections (can't set headers on websocket)
* Fix "Error found on undefined" log message for WebSocket conduits
* Add `restoring_websocket_session` event to allow plugins to restore session state (e.g., persistent login) when a WebSocket connects after server restart
* Add error codes (`SYNCABLE_NOT_FOUND`, `PERMISSION_DENIED`) to linkup error responses for reliable error handling
* Add exponential backoff with jitter to Syncable reconnection (prevents thundering herd on server restart)
* Add race condition guard to prevent concurrent `startSyncLink()` calls
* Properly invalidate old Syncable instances in `unDry()` - uses `JSON.alike()` to detect state mismatch after server restart (same version but different state), emits `replaced` event and calls `release()`
* Log unknown Syncable errors instead of silently ignoring them
* Add `Syncable.tryRecreate()` and `Syncable.recreate()` to allow Syncable subclasses to support recreation after server restart
* Move Syncable into its own namespace (`Alchemy.Syncable.Syncable`) and add `Alchemy.Syncable.Specialized` abstract class for syncables that support recreation after server restart
* Fix MongoDB 6 driver compatibility - remove dead code using removed `fullResult` option and handle write errors as exceptions instead of result properties
* Add support for sorting by associated model fields (e.g., `criteria.sort(['Project.name', 1])`) - previously the association prefix was silently stripped
* Fix nested schema associations with alias names - `getCriteriaForAssociation()` now correctly uses `options.associations` instead of only checking the model's schema
* Fix route section middleware order - parent section middleware now correctly executes before child section middleware
* Add `register_error` option to `distinctProblem()` - when true, also calls `registerError()` to report to error tracking services (Sentry, Glitchtip)
* Add error logging for unexpected `fs.stat` errors in `findAssetPath()` (permission denied, disk errors, etc.) - errors are reported to Sentry/Glitchtip via `registerError`, file-not-found errors are correctly ignored
* Fix silent error handling in socket helper - undry failures now call callbacks with errors instead of silently dropping responses (which caused hanging promises)
* Fix silent error when saving associated records - errors were silently swallowed, making saves appear successful when they failed
* Fix silent error when fetching associated records - errors were logged but never returned, causing code to hang
* Fix silent errors in fallback datasource's `_update` method - database errors were silently swallowed
* Implement `add_groups` functionality in settings `_addToMap` (was TODO) - now properly adds groups to the map
* Add `toEnumEntry()` method to settings Group class
* Add `Field#toJsonSchema()` and `Schema#toJsonSchema()` methods for converting Alchemy schemas to JSON Schema format (useful for MCP tool definitions, API documentation)
* Add `option_prefix` option to `toJsonSchema()` for context-specific titles/descriptions (e.g., `mcp_description` for AI tooling vs `description` for UI)
* Add `conduit_class` option to routes - allows routes to specify a custom Conduit class that will be instantiated and used instead of the default HTTP conduit
* Add support for compound indexes via `fields` array in `addIndex()` - e.g., `this.addIndex('my_index', {fields: ['field1', 'field2'], unique: true})`
* Fix compound indexes with explicit names not being created - `addIndex()` with a `name` option was returning early and never creating the index entry

## 1.4.0-alpha.12 (2025-07-11)

* Add `Conduit#isCrawler()` method
* Never persist `ClientSession` instances for crawlers
* Add `Alchemy#pruneCaches()` and `performance.prune_cache` setting to actually automatically prune the caches

## 1.4.0-alpha.11 (2025-07-10)

* Add `al-time` element, for properly rendering datetime values

## 1.4.0-alpha.10 (2025-07-10)

* Clone the `criteria` instance passed to Model find methods
* Don't override existing form method when applying route directive
* Update client-side IndexedDB datasource to work with new OperationalContext system
* Add short_title and icon_style to enum values
* Use `socket` value from the settings instead of environment variable
* Fix `query_fields` not getting cloned in a `Criteria` instance
* Add `Alchemy#getUrl()` as an alias for `alchemy.settings.network.main_url`
* Add `Criteria#matchesFilter(aql_or_value)` to make filtering easier
* Fix wrong field name in task service
* Fix `Expression.Field`'s `field` getter so it also finds fields of related models
* Let `matchesFilter` automatically add wildcards when none are present
* Allow quoted strings in `matchesFilter` for strict equal checks
* Make `Conduit#serveFile()` serve the error when the file can not be found

## 1.4.0-alpha.9 (2024-12-27)

* Fix `Conduit#parseRequest()` forgetting GET query parameters when overriding respone url
* Make `Model#aggregate(pipeline)` work again
* Fix `Alchemy#download(path)` breaking when no name is found to store file as

## 1.4.0-alpha.8 (2024-11-28)

* Fix `_modelInstance` cache when keys are not strings
* Fix certain settings not being applied if they're created after generating the main system setting object
* Fix settings proxy objects
* Regenerate the `alchemy.settings` object when updating any setting's value

## 1.4.0-alpha.7 (2024-10-10)

* End requests with an error when parsing posted body contents fail
* Make the max body & file size of a request configurable (per route)
* Add support for downloading `data:` uris with `Alchemy#download()`

## 1.4.0-alpha.6 (2024-09-11)

* Don't flatten objects when updating records, it causes too many issues
* Don't send null or undefined values to MongoDB when creating a record

## 1.4.0-alpha.5 (2024-08-16)

* Pre-release with updated dependencies

## 1.4.0-alpha.4 (2024-08-04)

* Make `AQL` trail placeholders default to explicit `null` values
* Add the abstract `Meta` field class: these should be used for fields that are not directly stored in the database
* Add association aliases as a meta field to model schemas
* Add `should_add_exports()` SCSS function
* Add `postcss-prune-var` dependency to remove unused variables from CSS files
* Don't make `Alchemy#getResource()` helper method overwrite params data
* Fix unnamed sub-schemas not being able to be normalized properly
* Add `ForeignKey` field
* Fix `Alchemy.Client.Schema.isSchema(value)` never returning true
* Add support for asynchronous custom schema values in the `Schema` field class
* Make the `Controller#model` getter try to get the model from the same namespace
* Use the correct model name (instead of constructor name) for schemas of a Route
* Allow `Field.Enum` values that are used by a `Field.Schema` field to refer to a document in a model, as if they were an association
* Remove support for adding `$_extra_fields` during saving
* Make `Datasource#toDatasource()` work without a callback
* Make `Datasource#toApp()` work without a callback
* Print a warning when a stage takes over 10 seconds to finish
* Add `OperationalContext` class for keeping track of complex operations
* Use new `OperationalContext`-based classes for handling `Datasource` operations, getting rid of callbacks
* Use `OperationalContext.Schema` for resolving subschemas
* Add support for the Protoblast environment properties

## 1.4.0-alpha.3 (2024-02-25)

* Also define the shared constants as globals in Hawkejs templates
* Add `Alchemy#extractCSSExport(css_path)`
* Implement custom SCSS importer logic
* Add `Alchemy#registerRequiredStylesheet(css_path)` and add it to the virtual "alchemy" SCSS module
* Fix asynchronous "computed" fields not being awaited before saving
* Fix `Loopback` conduits not having some GET parameters available
* Add more information to enums (icons, color, ...)
* Fix helper `Router#routeUrl()` throwing an error when the parameters arg is null
* Make `Router#applyDirective()` also set the route method if possible

## 1.4.0-alpha.2 (2024-02-19)

* Drop the correct already-existing index when trying to create a similar one
* Use field path when creating index names instead of field names
* Create Revision behaviour indexes, and do it on boot

## 1.4.0-alpha.1 (2024-02-15)

* Implement new settings system
* Replace old `sputnik` dependency with a new stages system
* Add default `App` classes
* Add `Plugin` class
* Refactor loading of requirements
* The `Alchemy.ClientSession` class should now be used as a map to store session data
* Fix `Field.Schema` contents not being converted from database representation when the schema also has a relation
* Make `Criteria#contains(value)` work as expected on array fields
* Don't cast empty strings to `0` values in numeric `Field` types
* Add `Field#is_nullable` option property
* `Field#cast()` should now handle null checks
* Split the `Criteria` class into `Criteria.Criteria` and `Criteria.Model` classes
* Remove the deprecated `DbQuery` class
* Let field/association constraints be a `Criteria` instance
* Add "AQL" (Alchemy Query Language) implementation
* Add `Model#findOne(conditions, options)` and `Model#findAll(conditions, options)`
* Make the `beforeAction`` method stop the action when explicit false is returned

## 1.3.22 (2023-12-21)

* Allow ending a non-file-serve `Conduit` response with a stream
* Actually only load the main app routes during the `routes` stage
* Pass the `debug` option to Protoblast's `Blast.getClientPath` method
* Add the `File#overwrite(contents)` method
* Add the document being removed to the `Model` `beforeRemove` callback argument
* Don't let `Object` fields throw errors when storing/reviving strings
* Add the `Syncable.setClientMethod` static method
* Catch errors in `#issueEvent()` calls
* Make `getDifference` and `getShared` helper methods support Maps

## 1.3.21 (2023-11-27)

* Add `Schema#addComputedField()` method
* Add `registerCustomHandler(type, fnc, weight)`, `getCustomHandler(type)` and `getAllCustomHandlers(type)` method to `Alchemy` class
* Let `Schema#getFieldChain(path)` accept PathEvaluator instances
* Add support for `constraints` option for associations, currently only used for front-end validation
* Added support for 'required' field option in schema association arguments
* Add `Model#beforeRemove(id)` support
* Allow adding validators to a model without options
* Fix `BigIntField#_castCondition(value)` method
* Add `Criteria#notEquals(value)` method
* Fix accessing `original_path` property of a `SocketConduit`
* Add `compute_after_find` option to computed fields
* Allow routes to have specific cache settings, and use them on the browser
* Begin work on implementing subschema fields based on associated data
* Add the `Mixed` field type
* Add ability for tasks to throttle when the system is too busy

## 1.3.20 (2023-11-04)

* Make `Base#callOrNext(name, args, next)` handle methods without callbacks
* Add `castToBigInt` and `convertBigIntForDatasource` to `Datasource` class
* Add `LocalDateTime`, `LocalDate` and `LocalTime` fields
* Make `TaskSchedules#startFromMenu()` return the started instance
* Add `Field.Decimal` and `Field.FixedDecimal` fields
* Fix `Field.Schema` schema resolution issue for dependent fields in root model schema
* Add `Model#beforeNormalize()` & `Model#beforeValidate()` saving callback methods
* Move `Model#beforeSave()` to after validation
* Make the `Decimal` classes globally available
* Allow passing a custom context to `PathEvaluator#getValue(context)`
* Fix `TaskService#initSchedules()` attempting to recreate already existing system schedules

## 1.3.19 (2023-10-18)

* Fix `Conduit#parseUrl()` not being able to parse the host & protocol of http2 requests

## 1.3.18 (2023-10-17)

* Add `Alchemy#setMaxEventLoopLag(max_lag)` method
* Set the `domain` property of cookies by default, based on `alchemy.settings.cookie_domain`
* Allow POSTed bodies to be plain text
* Add a `Conduit#session_cookie_name` property getter

## 1.3.17 (2023-10-15)

* Fix `Alchemy#findModule()` assuming some package is a module too fast
* Make `Alchemy#segment()` helper method print a comment when it fails
* Do a fallback call to `Conduit#prepareViewRender()` when starting rendering
* Add `Cron` class to work with cron expressions
* Let `Datasource.Mongo#collection()` return a promise
* Add `Conduit#in_webview` boolean property (based on `x-protoblast-webview` request header)
* If `alchemy.settings.url` is not set, use the first incoming request's url as the base url
* Add some more popup-options to `Conduit#redirect(url, options)`
* Implement index recreation if identical-named index exists with different options in Mongo datasource
* Also automatically set the `type_path` of a class, in addition to its `type_name`
* Add a MongoDB specific `Model#executeMongoPipeline(pipeline)` method
* Add `Alchemy#afterStart()` method
* Add `Alchemy#isProcessRunning(pid)` method
* Complete Task system implementation
* Added task menu item to Janeway + added actions to it & the session menu
* Sort the items in the `session` and `task` indicator menus
* Add a `start_task` menu to manually start tasks
* Make `time-ago` element update the last 60 seconds every second

## 1.3.16 (2023-10-05)

* Fix `Document#saveRecord()` throwing an error when a related record does not exist
* Allow `File#read()` to receive only a string for the encoding
* Fix `Model#getDisplayTitle` undefined variable reference
* Throw useful error when Sluggable behaviour finds no source fields
* Fix querying on datetime units when the field is nested
* Make sure errors thrown in the `handleResults` function of `Datesource#read` get propagated properly
* Add `Field.Schema#force_array_contents` feature, so a field like ACL's `Permission` field can use it
* Add the `is_system_route` property in `Route` to signify routes designed for non-end-user interaction.
* Add `size` property to the `FieldSet` class
* When filtering on a translatable field, don't restrict it solely to the presently set locale when the translation functionality is switched off
* Upgrade `mongodb` client from `3.6.6` to `6.1.0`, requiring quite a few fixes
* Minimum node version is now also `v16.20.1` because of the mongodb upgrade
* Upgrade all dependencies
* Don't log `.js.map` 404 errors
* Add `Conduit.Socket#is_connected` property
* Add checksum support to the `ObjectId` class
* Add `Conduit#getController(controller_name)` to get/create a controller instance

## 1.3.15 (2023-07-03)

* Make `Conduit#redirect()` reset the tested middlewares set

## 1.3.14 (2023-06-24)

* Disable sourcemaps when minification is on
* Do not send response headers that were set to `null`
* Make sure that serving compressed file streams have no `content-length` set

## 1.3.13 (2023-06-17)

* Add `Alchemy#getDisplayTitle(value, max_length)` method
* Add `DataProvider#getById(id)` method
* Implement missing `RemoteDataProvider` methods
* Set the `content-length` response header when serving files
* Add `getDisplayTitleOrNull` method to model & document

## 1.3.12 (2023-05-29)

* Fix path param definitions with fields starting with a non-letter breaking
* Add `context` config to `DataProvider` class

## 1.3.11 (2023-05-09)

* Add `Alchemy#registerErrorHandler(fnc)` and `Alchemy#registerError(err, info)` methods
* Add `handle_uncaught` config

## 1.3.10 (2023-04-20)

* Emit the `ending` event when a conduit ends its response
* Add the `SessionScene` class
* Don't let the browser create the same websocket link twice
* Add the `scene_id` property getter to the `Linkup` class
* Let the `Linkup` class wait for the `connected_to_server` event before becoming ready
* Don't just unlink `Linkup` instances when they're destroyed, emit events and inform the other side
* Add the `Syncable` class: synchronized instances between server & browser over websockets
* Disable ajax navigation to routes in a different section
* Fix `Document` instances no longer being applied correctly when using in `Router#routeUrl()` helper
* Also send the `scene_id` to the client as an exposed variable
* Destroy linkups correctly when their sockets disconnect
* Make `Syncable` queue calls happen in their original order
* Add the `Document#getTranslatedValueOfFieldForRoute()` method

## 1.3.9 (2023-03-10)

* Prevent the `Router#routeUrl()` helper from destroying the original parameters object

## 1.3.8 (2023-03-02)

* Use `Conduit#active_prefix` property instead of `Conduit#prefix` to set a criteria's locale
* Add `Alchemy#getRoutes()` to get a live map of all the routes
* Only remove sheets that still have a parent node on stylesheet reload
* Fix the language switcher's fallback route generation
* Add the `Breadcrumb` class and use it for marking the active link

## 1.3.7 (2023-02-26)

* Make models sort by descending primary key by default, instead of ascending created date
* Add `Field#valueHasContent(value)` method, to check if the given value can be considered not-empty
* Add schema and parameter definitions to routes + allow use of documents as route parameters
* Allow `Alchemy#segment()` helper method to not print the placeholder

## 1.3.6 (2023-02-20)

* Don't retrieve sessions via browser fingerprint
* Let helper method `Router#routeConfig()` return early when no name is given
* Only call `Field#checkIndexes()` when it's attached to a schema
* Turn MongoDB write errors into violations
* Add `BigInt` field
* Properly parse class paths in `PathParamDefinition`
* Make sure redirects to an external website are turned into hard redirects
* Fix `Sitemap#getXmlBuilder()` and add `prefix` parameter
* Move the `BackedMap` class to Protoblast

## 1.3.5 (2023-02-12)

* Upgrade `socket.io` dependencies
* Upgrade `mocha` dependency
* Upgrade `formidable` dependency (but stay on `v2.1.x`)
* Upgrade `terser` dependency to `v5.16.3`
* Show a default listening-url when starting with a port number
* Fix some issues on the default info page

## 1.3.4 (2023-02-11)

* Add XML generation support to the `Sitemap` class
* Log error instances during request handling on development environments
* Throw an error when trying to select an association on a `Criteria` without an attached model
* Allow disabling minification of certain javascript client files using `@alchemy.minify.false` annotation
* Allow supplying a model instance to a new Criteria on init
* Fix `DocumentList` instances having the wrong number of `available` records
* Add relationship methods to the client-side `Schema` class too

## 1.3.3 (2023-01-30)

* Add `fallback` option to `Document#getDisplayFieldValue(options)`, so it can return null if no useful value is available
* Don't add sitemap entries without a valid title
* Fix validation throwing an error when checking unexisting nested values
* Actually use `source_map` setting

## 1.3.2 (2023-01-24)

* Fix calling non-existing `next()` method in the client-side Base class
* Only expire postponements after 3 minutes instead of 30 seconds
* Handle postponement expiry better
* Rename `toobusy` setting to `max_event_loop_lag`
* Add `max_system_load` setting
* Add `Alchemy#addToobusyCheck(fnc)` to add more methods to check toobusy status with

## 1.3.1 (2023-01-23)

* Catch errors when cloning current document data
* Fix bug where SchemaField schema can't be processed properly
* Add `Field#getOptionsForDrying()` method
* Fix SchemaField & Enum schema nesting issues
* Fix nested `SchemaField` not being processed correctly
* Also set the `primary_key` and `display_field` property on client-side Model classes
* Fix client-side model inheritance order issues
* Let the `Router` directive also check an element's internal variables for route parameters
* Let migrations handle raw datasource data
* Upgrade protoblast to version 0.8.0
* Upgrade hawkejs to version 2.3.0
* Add `Types` and `Classes` global on the client-side
* Statically expose the `alchemy_layout` settings
* Only log 404 errors when on a development environment
* Implement method signature for `Validator#validateFieldValue()`
* Rename `Conduit#postpone()` to `Conduit#postponeResponse()`
* Add `Conduit#postponeRequest()` to also delay the processing of the request
* Fix `ip` property of `Socket` conduit
* Add `lagInMs()`, `isTooBusy()` and `isTooBusyForAjax()` methods to the `Alchemy` class
* Add `lag_menu` setting, which will display the current lag as a Janeway menu item
* Add the `can_be_postponed` option to routes
* Automatically postpone requests when the server becomes too busy
* Add the `Postponement` class
* Put new requests in a queue when the server becomes too busy
* Show simple error text messages when the server is too busy
* Add `Alchemy#systemLoad()` method to get the total system load as a percentage
* Add `Alchemy#http_request_counter` property to keep track of the total number of requests
* Add `Postponement.total_postponement_counter` property getter to keep track of the total number of queued requests
* Add the `postpone_requests_on_overload` setting
* Fix `Alchemy#distinctProblem()` still being too verbose

## 1.3.0 (2022-12-23)

* Add `Inode.from(path)` to get the correct Inode instance
* Add `File#getHash()` and `File#getMimetype()` methods
* Add `Alchemy#download()` method and deprecate `Alchemy#downloadFile()`
* Add `file_hash_algorithm` setting
* Only set `content-type` when serving files if it's not empty
* Fix field rules being added twice when a schema was unserialized
* Add `setResponseUrl(new_url)` method to `Conduit` and `Controller`, and deprecate `Conduit#overrideResponseUrl(new_url)`
* Improve mimetype detection and move it to `File.getMimetype()`
* Add `File#createReadStream()`
* Make `Blast.Types` available as the global `Types` variable
* Manually set the mimetype of served css & javascript middleware files, so Magic doesn't have to be used
* JavaScript mimetype is now `text/javascript` instead of `application/javascript`
* Allow specifying a prefix to `Document#getDisplayFieldValue()` in case it's not translated yet
* Fix translatable field values always being queried for *any* translation instead of a specific one
* Add `has_translatable_fields` property to `Model` and `Schema`
* Add `title` property to routes
* Make the helper `Router#routeUrl()` method work without a renderer on the server side
* Rewrite `Conduit#serveFile()` using Protoblast's new typed method support
* Add `Sitemap` class for automatically generating a sitemap based on available routes
* Fix querying on a specific property of a datetime field that seperately stores its units
* Regenerate exposed route data when new routes have been added after initial generation
* Add `Conduit#setRouteParameters(parameters)` so that route parameters can be updated instead of totally replaced
* Set a default `locale` option for new `Criteria` instances when a `Conduit` is available
* Fix translatable field values not being queried correctly
* Add a `description` getter to the `Field` class
* Add `Router#isLocalUrl(url)` method to the Router helper
* Make the `Base#issueEvent()` method return a pledge
* Rewrite route parameter parsing
* Add the `option` argument to the `Alchemy#routeUrl()` method, so the prefix/locale can be set
* Let a `PathDefinition` instance know what prefix it is for
* Add the `Document#getTranslatedValueOfField()` method, which will re-query the database for translations
* Refactor the `Route#callController()` and `Route#callControllerAssignments()` methods
* Add the `visible_location` property to `Route` instances
* Eagerly supply translated route parameter values for the language switcher
* Don't use urls with missing parameters in the language switcher
* Set the response url using the `visible_location` route property if it's set
* Add support for the new `getDescendant(name)` class method of Protoblast to the `getMember()` class method
* Re-check the mimetype of uploaded files, because browsers lie
* Always store the original document's record if it contains object fields
* Accept paths in `Document#hasChanged(name)`
* Fix `Document#hasChanged()` methods reporting wrong value in `Model#beforeSave()` methods
* Don't log missing schema warnings when not debugging
* Add the `FieldSet#clear()` method to remove all added fields
* Add `Alchemy#distinctProblem(id, message, options)` logger
* Fix serving dependency files breaking after the first serve

## 1.2.8 (2022-11-13)

* Fix the info view

## 1.2.7 (2022-11-02)

* Fix uploaded files breaking since last `formidable` upgrade
* Rename `Model#displayField` property to `Model#display_field`
* Also make `Model#getDisplayTitle()` method available for client-side models
* Fix `Router` directive marking every link as being the active link
* Also use the `Conduit#active_prefix` property for translating items
* Add `allow_fallback_translations` alchemy setting and set it to false by default
* Add `Conduit#routeUrl()` method (fixes loopback urls using wrong prefix)
* Log errors thrown during plugin stage
* Make `Alchemy#findModule()` module_dir result actually return the directory of the module
* Make style middleware call the next middleware function when no style is found
* Add available methods to client-side routes data
* Make `Alchemy#getResource` helper method check available methods first
* Remove `Base.makeAbstractClass()` method, it's part of Protoblast now
* Add support for reloading Janeway's screens
* Add `keep_classnames` option to the terser minifier
* Make sure `Criteria` limit, page & skip options are numbers
* Add client-side `Alchemy#hasPermission(permission)` method
* Also set the `conduit` property to documents being sent to hawkejs

## 1.2.6 (2022-10-02)

* Don't overwrite existing `Conduit#active_prefix` property with a default value
* Also add translated nested (schemafield) fields to the `$hold.translated_fields` Document property
* Make class type_name and title configurable
* Fix records being translated twice when requested over the API
* Fix `Alchemy#downloadFile()` trying to pipe null into a stream
* Upgrade `formidable` to v2.0.1 (fixes multiple values)

## 1.2.5 (2022-07-23)

* Prevent `FieldConfig#getModel()` from throwing errors
* Always add private field info to Document when `keep_private_fields` is enabled, even if the field is empty
* Fix random fields being removed when sent to Hawkejs
* `Schema#getFieldChain()` should not return method functions as if they're fields
* Add translated fields to the `$translated_fields` held option in a Document
* Add `Criteria.cast()`
* Make stylesheet reloading smoother (remove old version *after* loading new one)
* Try to use `sass-embedded` before falling back to the slow `sass` package
* Allow setting a type in a `FieldSet`/`FieldConfig` instance
* Add basic permission support for plugins to implement
* Fix kept private fields not getting field getters
* Remember which routes a conduit instance has already been tested against
* Deduplicate `current_url` logic
* Fix `Route#generateUrl()` method
* Allow rewriting a requested url parameter
* Allow `!Route.languageSwitcher` directive to be used on single anchors
* Add `alchemy_settings(path)` SASS function

## 1.2.4 (2022-07-06)

* Fix infinite loop when looking for the `conduit` property in a Controller instance
* Add `Alchemy#getClientModel()` method
* Add `Base.getClientClass()` static method, like the existing `ClientBase.getServerClass()`
* Allow using private fields client-side when needed
* Add basic `__` translation method to `Alchemy.Element`
* Getting a model class with an empty name should just return the base model on the client-side too
* Don't add a SchemaField's associated data on the client-side

## 1.2.3 (2022-07-04)

* Fix `FieldConfig` not reviving model & association fields
* Also add a `hawkejs` property to the client-side `alchemy` instance
* Filter out certain options from serializing for `DocumentList` and `Criteria`
* Make better use of the `assoc_cache` when populating records
* Use Hawkejs as a singleton
* Upgrade `protoblast` and `hawkejs`

## 1.2.2 (2022-06-29)

* `Alchemy#requirePlugin(name)` will only execute the plugin if the `plugins` stage has already started
* Throw an error when a field does not exist during compiling of a criteria
* Fix `Conduit#handleUrlLocal()` method trying to use an undeclared conduit instance
* Make `alchemy.use()` use dynamic imports for ESM modules
* Add `DataProvider` class
* Make `FieldSet` and `FieldConfig` aware of the model they're working with
* Allow adding `field_options` when adding an association to a schema
* Update paginate component

## 1.2.1 (2022-03-16)

* `Router#routeUrl()` should strip away regexes
* Add `Alchemy#createSchema()` method
* Fix `Element#getCurrentUrl()` returning old url during render in the browser
* Emit `generate_static_variables` event when generating static variables
* Add `BackedMap` and `EnumMap` and use it for enum fields

## 1.2.0 (2022-02-20)

* Fix request files not being set correctly when using a nested form path
* Fix associated field selections not being queried
* Make `Model#getField(path)` support getting associated fields
* Allow comparing any type of field to a RegExp
* Fix `Model#eachRecord()` expecting each record to be a document instance
* Implemented `Model#beforeSave()` methods should now return a promise
* Add basic migration system
* Upgrade dependencies (that don't cause trouble)

## 1.1.8 (2021-09-12)

* Add `conduit` getter to the Base class
* Use Protoblast's temp file methods instead of `temp`
* Add `/hawkejs/static.js` middleware
* Use `sass` instead of the deprecated `node-sass`
* Use Protoblast's slug method instead of mollusc
* Add some more Directory & File methods

## 1.1.7 (2021-06-11)

* Add `Alchemy.Criteria.FieldConfig#getDisplayValueIn(data)` method to get a simple string representation of a value
* Check field class constructor in `Schema#addField()`
* Allow RegExp values for String fields during a query
* Requesting a route with the wrong method will now return a 405 error (Method Not Allowed) instead of a 404
* Fix client `Model` classes not being able to perform a query when running on the server in loopback mode
* Fix `time-ago` element refreshing every second when counting down to a date
* Fix the `Loopback` conduit sometimes setting the wrong route method

## 1.1.6 (2021-04-29)

* Switch from `uglify-es` to `terser` for minifying JavaScript files
* Allow overriding any setting from the command line
* Use `Branch` class for clearing model cache

## 1.1.5 (2021-01-21)

* Fallback to the `ENV` environment variable to set the environment
* Fix rendering of segments
* Fix Loopback conduits not setting the correct data when only provided with a route name
* Set the `Hawkejs.Renderer` language once we have a prefix
* Automatically add the `hreflang` attribute to links created with the Router helper
* Fix `Conduit#url` property having the wrong path set
* Load `helper_datasource` and `helper_field` folders before main `helper` folder
* Add `Alchemy#checksum(value)` method
* Throw an error when a class instance is used as a criteria condition
* Fix breadcrumbs for routes that contain objects
* Apply active-link breadcrumb classes while creating the anchors

## 1.1.4 (2020-12-10)

* Fix certain socket linkup packets not being json-dry encodes
* Make `Alchemy#findImagePath()` return a promise
* Make `FieldConfig` class more aware of paths
* Fix `Validator#validateFieldValue()` throwing an error when a field contains multiple violations
* Fix Schema fields not translating translatable fields
* Fix `Validations` errors always having only max 1 field error

## 1.1.3 (2020-11-12)

* Add `Schema#clone()` method
* Add `Schema#field_count` property
* Fix `Schema#addField()` throwing an error when adding a schema field on the browser side
* Added `Criteria#page(page, page_size)`
* `Conduit` classes have been moved into the `Conduit` namespace
* `Conduit.Loopback` now correctly sets the method & body
* Added `Criteria.FieldSet` and `Criteria.FieldConfig` classes
* Object responses via `Conduit.Loopback#end()` will now first be cloned with the `toHawkejs` clone option
* `Model#find()` will now reject when no `datasource` property is set
* Add support for `fonts` asset folders
* Add `CustomElement#getCurrentUrl()` method

## 1.1.2 (2020-10-08)

* Fix Client class methods not being set on the server-side for classes defined in a plugin
* Add `Criteria#isEmpty()` field check
* Add `Linkup#demand()` method
* Add `--socket` startup argument support
* When the given socket path is a directory, create a socket in that directory with the current project name
* Add `--url` startup argument, which will print the url in the console
* Add `--preload` startup argument, which will load the homepage & the client file on startup
* Allow opening redirects in a popup window

## 1.1.1 (2020-07-24)

* Add `Base.mapEventToMethod()` to register simple emitted events names to methods per class
* Add `Base#issueEvent(name, args, callback)` which will use the mapped event-to-method map to execute the method first & then emit the events
* Implement the new event-and-method flow in Controller & Models
* Already set the Hawkejs Renderer `is_for_client_side` property before calling the middleware
* All the properties of the `parameters` property will be used in the Router directive

## 1.1.0 (2020-07-21)

* Add `Schema#getDatasource()` which returns a pledge that resolves to the datasource
* `Alchemy#requirePlugin(name, attempt)` will now attempt to load the plugin if it hasn't been done yet
* Add `Criteria` class, which replaces the messy `DbQuery` class and is a query builder to boot.
* The `Datasource` & `Field` class is now also available on the client side
* Typedefs in routes can now contain fields, like `/{[Model._id]custom_id_name}/`
* Add `Models#load_external_schema` boolean property
* Add `second_format` option to Date & Datetime fields, allowing you to save Date as a timestamp
* Add `Datasource#allows(name)` to see if read/create/remove/update is allowed
* Add `Inode` namespace & `File` & `Directory` classes, as our way of dealing with files
* Also set the `method` property on the client-side `Conduit` instance
* Replace `Document.$main` object with save result
* Add `Model#findByValues` and `Model#findAllByValues`
* Add `Router#serveDependencyFile()` for when you want to serve a file from within a dependency
* Decode path parameters using `RURL.decodeUriSegment()`
* Add `$hold` property to Document class, which are also sent to the client
* `Conduit#redirect()` now has a `hard_refresh` option, to force a non-ajax redirection
* `DocumentList` can now be iterated over
* Removing the cached client file will no longer cause 404 errors
* Conduit responses can now be ended with a buffer
* Sessions will emit the `removed` event when they're being removed
* Websocket messages will no longer be resent upon reconnect
* Add `populate`  method to `DocumentList`
* When adding an association to a model, an index will automatically be made
* Uploaded files now use Alchemy's `Inode.File` class
* The `Criteria` class can now be asynchronously iterated over
* The `Fallback` datasource will now use the `read` method instead of `_read`
* Add `Schema.isSchema()` method
* `Enum` values will now also be serialized for the client-side config
* The `Router` helper directive will now look for a `url_attribute` property on the target element
* Add custom Error classes under the Classes.Alchemy.Error namespace
* Re-added validation support with the `Validator` & `Violation` classes
* Use `Blast.fetch()` in the `Alchemy#request()` method
* Rename `Model#findById()` to `Model#findByPk()`
* Add `Document#refreshValues()` to re-query the data from the database
* Allow individual associations to be resolved by the datasource itself
* Throw an error when trying to set a Document's data record to an invalid value
* Fix getting the path of fields in a subschema
* Add `Schema#getFieldChain(path)` and `Field#getFieldChain()`
* Add `FieldValue` class and use it for the new `Field#getDocumentValues(document)` method
* Add `Alchemy#getPrefixes()` to get the prefixes object on the server & client
* The `Alchemy#pickTranslation()` method now also accepts a conduit as prefix choices
* Add source-map support

## 1.0.8 (2019-01-12)

* Fix for package.json dependency version error

## 1.0.7 (2019-01-12)

* Setting `prefer: "client"` and `layout` property on a Route will let the client render the action once the base layout is loaded
* Add default `Conduit#notAuthorized()` and `Conduit#forbidden()` method
* Add support for some basic `policy` property on a Route
* Make the `Scene#interceptOpenUrl` method set the internal `breadcrumb` variable
* Add appcache support
* The `offline_clients` setting needs to be truthy in order to send an appcache manifest
* Fix `Schema#getField()` not looking in the subschema of a SchemaFieldType
* Fix `Model#find('count')` returning wrong value when result is 0
* Add `Alchemy#getMedHash()` function to get a simple, non-verification hash of a file
* The `Conduit#body` property can now be overwritten
* Allow json-dry data from logged-in users during a readDataSource request
* Add `FieldType#datasource` property
* Add `Datasource.setSupport(name, value)` and `Datasource.supports(name)`
* Use `Datasource.supports('objectid')` to see if it understands ObjectID instances
* Add `Alchemy#statPath(path, options)` function
* Allow `Model.addField()` to override already existing fields
* Add pledge support to `Alchemy#openUrl()`
* `Alchemy#findPathToBinarySync()` will now also look in the `/bin/` directory
* Deprecate `Alchemy#List()`
* Add more unit tests

## 1.0.6 (2018-12-06)

* Add `Document#is_new_record` property
* Fix `Document#[Symbol(alike)]` method
* Fix bug in SluggableBehaviour always assuming an existing record will be found
* Work around adding document methods before parent model is ready
* Make client-side Document classes inherit from correct parent
* Allow querying for extraneous, out-of-schema fields by passing the `extraneous` option
* Fix renderings of client-side Controller actions
* Use aggregate `sortByPath` in client-side IndexedDB search
* Add `Alchemy.Client.Document.getClassForUndry()` method
* `Model#saveRecord()` will now throw an error when a regular object is passed instead of a Document instance
* Add HTML field type
* Convert raw datasource data back to app-readable data after a create or update
* Add `Document#getLocalVersion()` and `Document#getLocalVersionIfNewer()` for in the browser
* Convert document data using `toServerSaveRecord` method before sending to server
* Set a reference to the current controller on the `conduit` instance

## 1.0.5 (2018-10-18)

* Submitting data over a socket will now also be JSON-DRY'd
* Allow the server to use the client-side only controller if no server-side controller is found
* Add validator classes
* Add `Document.isDocument(obj)` static method
* Make the save methods use a `Document` instance instead of a simple object
* Add `Alchemy#findPathToBinarySync()` for finding a path to a binary
* Fix copying & moving files on mac os
* `Schema#addAssociation()` will no longer add a localKey if it already exists
* Allow passing options to `Document#addAssociatedData()` and make it return a pledge
* Also clear the client-side model cache when clearing the server-side class cache
* Add export/import functionality
* Clone object with `toHawkejs` method before stringifying when calling `Conduit#end()`
* Add `undefined` "from" property to postcss options to prevent annoying warning

## 1.0.4 (2018-08-27)

* Don't create a `db` instance when the MongoDatasource fails to connect
* Add `Document#$attributes` property, where non-database values can be stored in
* Add `Document#hasChanged(name)` method, to check if values have changed
* Add `Document#resetFields()` to reset a document to its initial state
* Fix SluggableBehaviour
* Add `Document#needsToBeSaved()`
* Make `Document#hasChanged()` detect changes in object values
* Don't pass undefined `version` argument to `indexedDB.open()`
* Add `Document#[Blast.alikeSymbol]` method to check for likeness
* Add `Conduit#supports(feature)` to check for supported features (only async/await for now)
* Add `nodent-compiler` optional dependency for compiling async/await code for IE11
* The `PATH_ROOT` constant can now take its value from an environment variable
* Make `loadHelpers`  recursively load in a directory of helpers
* Add `Alchemy#isObjectId(obj)` to see if a string or object is an object id
* `Model#findById(id)` will throw an error when an invalid object id is given
* Document constructor code is now moved to `setDataRecord` method, so it can be shared with the client-side instance
* Add default `saveRecord` action to the Controller class, for client-side record saving
* Add `getModel()` method to the custom Element class
* Fix Paginate component interpreting empty filters as a regex
* Fix Paginate filter inputs not showing the filtered value
* Add `filtering` and `sorting` boolean property to `Pagination#getConfig()` method result
* Check if manual slug values are actually valid
* Add `time-ago` custom HTML element

## 1.0.3 (2018-07-12)

* Update alchemy info page
* `Schema#addField(name, type, options)` now allows you to directly pass a `Schema` instance as a type
* Fix `DocumentList#findNextBatch` looking for the `_options` property, when it should be `options`
* Also pass the `model` instance when creating a new `DocumentList` instance
* Fix `Document#remove` not finding the $model property
* `DocumentList` instances can now be created without any arguments
* Add `DocumentList#toSimpleArray()` which returns an array of simple objects with only the wanted fields
* Add `DocumentList.unDry` static method to the server-side class, because static methods don't get added by default yet
* Fix `Document#conduit` causing an infinite loop
* Change `Model.cacheDuration` to `Model.cache_duration`
* Make `Model#save()` and `Model#findById()` also return Pledges
* Make `Model#remove()`, `Document#remove()`, `Model#ensureIds()` return Pledges
* Make MongoDataSource use `findOneAndDelete` to remove a record
* Switched from `slug` dependency to `mollusc`, which is a fork with several fixes
* When the `port` setting is `null`, a random port will be tried. All other falsy values will still not start the server.
* `Alchemy#usePlugin(name, options)` now accepts a `path_to_plugin` option
* `Alchemy#usePath()` will no longer load `test` folders
* Fix paths equaling a prefix not working as you expect them to
* Don't start socket.io when `settings.websockets` is false
* Fix `Alchemy#broadcast(type, data)` not working
* Add `Model#getBehaviour(name)`, which gets an existing instance on the current model
* Add `Document#revert(revisions)` to revert to an earlier version of the document

## 1.0.2 (2018-07-07)

* Fix `DocumentList#available` always defaulting to the length of the current set
* Correctly parse `x-forwarded-for` in case there are multiple ip addresses

## 1.0.1 (2018-07-04)

* Fix `mongodb` dependency version

## 1.0.0 (2018-07-04)

* Split up old `Document` into `DocumentList` and `Document` class
* Add client-side `Document`, `Model` and `DocumentList` classes
* Class-specific `title` and `type_name` properties are now statics instead of protos
* Add simple HTTP `HEAD` method support
* `DbQuery` is now also available on the client side
* Added query matching code from nedb to `DbQuery`
* Removed nedb dependency
* Model & Controller are now their own namespace
* Added a Base class for the Client side + client conduit & controller
* Custom elements should inherit from `Alchemy.Element` from now on
* Add `Base#getClientPath` and `Base#getClientPathAfter`
* Add `Conduit#chooseBestLocale(locales)` in order to get the best locale for the connection
* Also check `data-breadcrumbs` when activating links
* Starting the server with `--debug-requirements` will print info about which files are loaded using `alchemy.use`

## 0.5.0 (2018-01-05)

* Wait for `Blast` to load before starting the `startServer` stage
* `usePath` will now always first load in files and THEN directories
* Renamed the `Alchemy.Command` class to `Alchemy.Task`
* Added `applyButton` to `Pagination` helper
* You can now set multiple `Pagination` filters
* Helpers are now under the Hawkejs namespace
* Added `Model#eachRecord(options, task, callback)`, which returns a `Pledge`
* Setting `store_units` option on a Date field will store its unit info along with it
* Parse useragents using the `useragent#lookup` method, which caches strings
* Calls to `Conduit#error` will now also be emitted as a `conduit_error` event on the main `alchemy` instance
* A `Route`'s options will now be stored in the `options` property
* `Route#generateUrl` can now also accept a regular options object instead of a `Conduit`
* Don't use `let` in the `Alchemy.Base` class, since it's also used in the browser
* If a minified cached asset (stylesheet or script) gets deleted, re-minify it instead of blocking the request
* The session store is now stored under `alchemy.sessions`
* Request URLs ending with only a prefix, and no slash, will now also work
* `Route#match` will now use `decodeURIComponent` when extracting url parameters
* The helper `Router#printRoute` can now be used to only print an opening anchor when used in combination with `Router#closeRoute`
* Added `PostCSS` and `autoprefixer` package
* `Alchemy#pickTranslation` will give correct results when given prefix is falsy
* The `StringFieldType` will now pick a translation in case the database value was an object
* Add "segments", view blocks that have a specific route
* Make `Model.find` return a `Pledge`
* Mark the `Model` class as being an abstract class
* Add UglifyJS global_defs for `Blast.isNode` and `Blast.isBrowser`

## 0.4.3 (2017-09-07)

* Fix: don't set gutter on `Janeway#print` output when Janeway is not active
* Fix: Client-side `Alchemy#switchLanguage` will now work when there are get queries
* Add `use_found_prefix` to model search options. This used to be hard-coded yes, but now it is false by default
* Calculate etag using `Object.checksum`, as fowler has too many collisions
* Set the current active prefix using `internal` and `expose` as 'active_prefix' (`Conduit#prefix` will not be set, because that is only used when it's in the path!)
* If header `x-alchemy-default-prefix` is set, use that as *default* prefix. This differs from `x-alchemy-prefix`, as that is a hard override.
* Fix `useragent` not having the `satisfies` method
* Fix `socket.io.js` not being served
* Only create a dgram socket when it is needed
* `getResource` of the `Alchemy` helper will now always add the data object as the second argument (it used to do 2 different things on loopback or client)
* Upgrade `protoblast` dependency to 0.3.10

## 0.4.2 (2017-08-27)

* Remove quotes from `content-type`'s UTF-8
* Add `Controller#safeSet`, which uses `encodeHTML` to set strings
* The session cookie has `httpOnly` enabled
* Add `Conduit#is_secure` property
* Enable the `secure` option by default when setting a cookie on a secure connection
* Fix path traversal security bug in `findAssetPath`
* The `scene_start_` cookie will only live for 15s in stead of 10 minutes

## 0.4.1 (2017-08-11)

* Setting `sort` to false will now actually disable sorting
* Fallback translations `__` will now be picked
* Send hawkejs templates using regular JSON, not JSON-dry
* Fix urls not being generated properly when using prefixes
* Add `Controller#renderDialogIn` so dialogs can be rendered from the server side, too
* Let the Mongo datasource retry to reconnect a near infinite amount of times
* `Alchemy#downloadFile` now uses `Blast#fetch`
* Alchemy will now exit when the parent process does
* Add languageSwitcher
* Number fields with value null won't be cast to 0 anymore
* `Conduit#redirect` now uses temporary (301) redirects by default
* Disabling a find's `recursive` will now also apply to a subschema
* Hidden files (starting with ".") or the "empty" file will no longer be loaded
* You can now set parameters using `Conduit#param(name, value)`
* `Conduit#param(name)` will now also look in the cookies
* Add support for `assume_https` config and `x-forwarded-proto` header
* Alchemy won't listen to multicast address by default

## 0.4.0 (2017-04-17)

* Fixed router issue in the Alchemy helper
* `PATH_*` globals are now constants
* Removed `APP_ROOT`, `PATH_APP` has been available for years
* The version of your app and alchemy itself are added to `process.versions`
* The global `alchemy` object is now an instance of the `Alchemy` class
* Added `Alchemy#makeNextRequireStrict()` which adds `use strict` to the next required module
* Fixed adding indexes to nested fields
* Automatically add 2dsphere index to Geopoint fields
* Added `qs` dependency so nested GET parameters can be decoded properly
* Add cache method to client-side `alchemy#fetch` method
* A model's Document class will now inherit from that model's parent's document class
* Self-referencing Schema fields are no longer queried for now, this causes deadlocks to occur
* Add `alchemy.__` to client-side javascript
* Also emit the full linkup packets as a 'linkup_packet' event
* Base class fixes
* Add hawkejs multiple-template serving middleware

## 0.3.3 (2017-01-21)

* Fix $or grouping during normalization of `Query` conditions
* Further split up the `Conduit` class
* Fix some `Resource` issues in the alchemy helper
* Add a `Document#toArray()` method
* Put non-translated, orphaned, strings in a '__' prefix when fetched from server
* Optimize `Model#ensureIds`
* Add router section identifiers (for in selects, ...)
* Add `conduit` property getter to `Document`
* Fix new cookies being ignored on a redirect
* Set option `set_updated` to false during saving so the `updated` field won't be changed
* Add `of_group_name` static property to classes
* Add `count` as find option
* Add `Model#beforeSave` callback support
* Pass query options to `Document`
* Set `x-history-url` on internal redirect (and expose to hawkejs)
* Change cache-control to cache for max 1 hour (in stead of 1 year)
* Add options to the `Document#save` method
* Find next batch of limited find results using `Document#findNextBatch`
* No longer die when trying to use a "priviliged" port
* Upgrade protoblast to version 0.4.0
* Upgrade hawkejs to version 1.1.2

## 0.3.2 (2016-10-19)

* Forgot to upgrade the Janeway package

## 0.3.1 (2016-10-19)

* Upgraded NPM packages
* Set terminal title using Janeway
* Fixed inheritance issues
* Janeway can now also be disabled by setting the DISABLE_JANEWAY env to 1
* Setting `alchemy.settings.silent` to true will disable the custom `log` calls

## 0.3.0 (2016-10-04)

* Added Base class in Alchemy namespace
* `alchemy.classes` has been removed in favor of `Classes`
* Added Command class
* Associated record data will now also be saved
* Sluggable behaviour has been fixed
* Add `file_path` property to `useOnce` require errors
* Bugfixes in the Router helper
* Allow registering modules as null
* Load mmmagic on-the-fly, don't preload bcrypt and chokidar
* Add `alchemy.broadcast` which broadcasts to every connected websocket scene

## 0.2.2 (2016-07-02)

* Update socket.io dependencies, fixing reconnection issues
* Added `log.once(id, ...)` to log a specific message only once
* Added `log.less(id, ...)` to log messages only once per second
* Added `log.setLessConfig` if you want to set specific limit for log.less

## 0.2.1 (2016-06-27)

* ClientSocket now has an `offset` and `latency` property plus `now()` timestamp method
* SocketConduit now has an `ip` property
* `ModelDocument` now has an `init` method that gets called on creation

## 0.2.0 (2016-06-26)

* Switched to Hawkejs v1.0.0
* Removed cruft (continuation, ...)
* Removed old Nuclei-way of defining classes
* Added new classes:
  - Conduit
  - Schema
  - Router
  - Route
  - FieldType
  - Datasource

## 0.1.0 (2014-09-10)

* Remove mongoose & MongoDB eval code (still need to add validation support)
* Added sluggable behaviour
* Added Object.isEmpty method
* Array.cast converts array-like objects to regular arrays (but not Strings),
  if the variable is undefined an empty array is returned
* Add 'score' method to String prototype, to determine how similar strings are
* Add 'alchemy.after' method, which will do something after the given event has
  been emitted, even if it has been emitted in the past
* Add hasValue and getValueKey to Object, also works on arrays
* When saving data you can pass the 'allowedIndexes' option, which should be an
  array of indexes allowed to be looked through for existing records.
  If it's an empty array, only the _id will be used. If it's false, every index
  is used.
* Add 'divide' method to Object, which creates a new array where every key-value
  pair is a new object
* Spin off prototype & inflections to new module: protoblast
* Added publishable behaviour

## 0.0.1 (2014-04-04)

* Finalise version 0.0.1 after a year of initial development,
  now we can start removing mongoose.
