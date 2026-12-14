// stripe-payment-sheet spec draft v2 (revised in response to the counterexamples found in v1)
// Changes:
//  - Removed intent-type. The confirm method is determined from the secret prefix (anything other than pi_ / seti_ is a load failure)
//  - present() holds only one Promise. If called while presented or confirming, it returns the same Promise
//  - present() during loading presents the sheet if loading succeeds, and resolves with Failed if it fails
//  - present() in a state where the sheet cannot be shown (LoadFailed / Completed / Errored) resolves immediately with Failed
//  - Changes to the secret are deferred while confirming (the model disallows changes during confirmation)
//  - If the secret changes while presented, resolve with Canceled, close, and then reload
//  - On a non-retryable error (e.g. the intent is in an unusable state), emit Failed and move to Errored
module sheet_v2 {
  type Phase = Idle | Loading | Ready | LoadFailed | Presented | Confirming | Completed | Errored

  type Confirm = { gen: int, method: str, kind: str }

  pure val MAX_GEN = 3

  var phase: Phase
  var gen: int
  var secretKind: str          // "none" | "pi" | "seti" | "other"
  var inits: Set[int]
  var confirms: Set[Confirm]
  var pending: bool            // whether there is an unresolved present() Promise (at most one at any time)
  var wantOpen: bool           // reservation to present once loading completes
  var created: int             // number of Promises created
  var resolved: int            // number of Promises resolved
  var stripeSucceeded: int
  var completedEmitted: int
  var canceledEmitted: int
  var failedEmitted: int
  var mismatchConfirm: bool
  var canceledAfterCompleted: bool
  var completedGen: int        // generation of the completed payment (-1 if not completed)

  // Determine the confirm method from the secret prefix
  pure def methodOf(k: str): str = if (k == "pi") "payment" else "setup"

  action init = all {
    phase' = Idle, gen' = 0, secretKind' = "none", inits' = Set(), confirms' = Set(),
    pending' = false, wantOpen' = false, created' = 0, resolved' = 0,
    stripeSucceeded' = 0, completedEmitted' = 0, canceledEmitted' = 0, failedEmitted' = 0,
    mismatchConfirm' = false, canceledAfterCompleted' = false, completedGen' = -1,
  }

  action unchangedCounters = all {
    stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted,
    mismatchConfirm' = mismatchConfirm,
  }

  // Set or change the secret. Not accepted while confirming (the implementation defers it until confirmation completes)
  action setSecret = {
    nondet k = Set("pi", "seti", "other").oneOf()
    val wasPresented = phase == Presented
    all {
      gen < MAX_GEN,
      phase != Confirming,
      gen' = gen + 1, secretKind' = k, inits' = inits.union(Set(gen + 1)), phase' = Loading,
      confirms' = confirms,
      // If presented, resolve with Canceled and close
      pending' = if (wasPresented) false else pending,
      resolved' = if (wasPresented and pending) resolved + 1 else resolved,
      canceledEmitted' = if (wasPresented) canceledEmitted + 1 else canceledEmitted,
      canceledAfterCompleted' = (canceledAfterCompleted or (wasPresented and completedGen == gen)),
      completedGen' = completedGen,
      wantOpen' = if (wasPresented) false else wantOpen,
      created' = created, failedEmitted' = failedEmitted,
      unchangedCounters,
    }
  }

  // Initialization completes. A prefix other than pi_ / seti_ is treated as a failure
  action loadResult = {
    nondet g = inits.oneOf()
    nondet ok0 = Set(true, false).oneOf()
    val ok = ok0 and (secretKind == "pi" or secretKind == "seti")
    val current = g == gen and phase == Loading
    all {
      inits.size() > 0,
      inits' = inits.exclude(Set(g)),
      phase' = if (current) (if (ok) (if (wantOpen) Presented else Ready) else LoadFailed) else phase,
      wantOpen' = if (current) false else wantOpen,
      // On load failure, the Promise waiting to be presented is resolved with Failed
      pending' = if (current and not(ok)) false else pending,
      resolved' = if (current and not(ok) and pending) resolved + 1 else resolved,
      failedEmitted' = failedEmitted,   // a load failure emits paymentSheetFailedToLoad, and the Promise is resolved with Failed
      gen' = gen, secretKind' = secretKind, confirms' = confirms, created' = created,
      canceledEmitted' = canceledEmitted, canceledAfterCompleted' = canceledAfterCompleted, completedGen' = completedGen,
      unchangedCounters,
    }
  }

  // present()
  action present = {
    val reuse = pending                                   // return the existing Promise
    val terminal = phase == LoadFailed or phase == Completed or phase == Errored
    all {
      created' = if (reuse) created else created + 1,
      // If the sheet cannot be shown, resolve immediately with Failed
      pending' = if (reuse) true else not(terminal),
      resolved' = if (not(reuse) and terminal) resolved + 1 else resolved,
      failedEmitted' = failedEmitted,   // present() in a state where the sheet cannot be shown only resolves the Promise with Failed; no event is emitted
      phase' = if (phase == Ready) Presented else phase,
      wantOpen' = if (phase == Idle or phase == Loading) true else wantOpen,
      gen' = gen, secretKind' = secretKind, inits' = inits, confirms' = confirms,
      canceledEmitted' = canceledEmitted, canceledAfterCompleted' = canceledAfterCompleted, completedGen' = completedGen,
      unchangedCounters,
    }
  }

  // Set the open attribute to true (does not create a Promise)
  action openAttr = all {
    phase == Ready, phase' = Presented,
    gen' = gen, secretKind' = secretKind, inits' = inits, confirms' = confirms, pending' = pending,
    wantOpen' = wantOpen, created' = created, resolved' = resolved, failedEmitted' = failedEmitted,
    canceledEmitted' = canceledEmitted, canceledAfterCompleted' = canceledAfterCompleted, completedGen' = completedGen,
    unchangedCounters,
  }

  // Close operation (close button / backdrop / ESC / open=false). Not allowed while confirming
  action close = all {
    phase == Presented, phase' = Ready,
    pending' = false,
    resolved' = if (pending) resolved + 1 else resolved,
    canceledEmitted' = canceledEmitted + 1,
    canceledAfterCompleted' = (canceledAfterCompleted or completedGen == gen),
    completedGen' = completedGen,
    gen' = gen, secretKind' = secretKind, inits' = inits, confirms' = confirms,
    wantOpen' = wantOpen, created' = created, failedEmitted' = failedEmitted,
    unchangedCounters,
  }

  // Submit. The method is determined from the secret prefix
  action submit = all {
    phase == Presented, phase' = Confirming,
    confirms' = confirms.union(Set({ gen: gen, method: methodOf(secretKind), kind: secretKind })),
    mismatchConfirm' = (mismatchConfirm or (methodOf(secretKind) == "payment") != (secretKind == "pi")),
    gen' = gen, secretKind' = secretKind, inits' = inits, pending' = pending, wantOpen' = wantOpen,
    created' = created, resolved' = resolved, failedEmitted' = failedEmitted,
    canceledEmitted' = canceledEmitted, canceledAfterCompleted' = canceledAfterCompleted, completedGen' = completedGen,
    stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted,
  }

  // Confirmation result: success / retryable error / non-retryable error
  action confirmResult = {
    nondet c = confirms.oneOf()
    nondet outcome = Set("approved", "declined", "fatal").oneOf()
    val success = outcome == "approved" and ((c.method == "payment") == (c.kind == "pi"))
    val fatal = outcome == "fatal"
    val current = phase == Confirming and c.gen == gen
    all {
      confirms.size() > 0,
      confirms' = confirms.exclude(Set(c)),
      stripeSucceeded' = if (success) stripeSucceeded + 1 else stripeSucceeded,
      phase' = if (current) (if (success) Completed else if (fatal) Errored else Presented) else phase,
      completedEmitted' = if (current and success) completedEmitted + 1 else completedEmitted,
      failedEmitted' = if (current and fatal and not(success)) failedEmitted + 1 else failedEmitted,
      pending' = if (current and (success or fatal)) false else pending,
      resolved' = if (current and (success or fatal) and pending) resolved + 1 else resolved,
      gen' = gen, secretKind' = secretKind, inits' = inits, wantOpen' = wantOpen, created' = created,
      canceledEmitted' = canceledEmitted, canceledAfterCompleted' = canceledAfterCompleted,
      completedGen' = if (current and success) gen else completedGen,
      mismatchConfirm' = mismatchConfirm,
    }
  }

  action step = any { setSecret, loadResult, present, openAttr, close, submit, confirmResult }

  // ---- Properties to uphold ----
  // Property 1: the present() Promise never loses its means of resolution (created = resolved + at most one unresolved)
  val noOrphanPromise = created == resolved + (if (pending) 1 else 0)
  // Property 2: if there is an unresolved Promise, the sheet is presented, confirming, or loading with a presentation reservation
  val pendingImpliesProgress =
    pending implies (phase == Presented or phase == Confirming or ((phase == Loading or phase == Idle) and wantOpen))
  // Property 3: every confirmation that succeeds on the Stripe side is reported as Completed
  val successIsReported = stripeSucceeded == completedEmitted
  // Property 4: only the confirm method matching the secret kind is called
  val methodMatchesSecret = not(mismatchConfirm)
  // Property 5: within the same payment (same generation), Canceled is not emitted after completion
  val noCancelAfterComplete = not(canceledAfterCompleted)
  // For reachability checking (if a violation is found, Failed is reachable)
  val failedNeverEmitted = failedEmitted == 0
  val allProps = noOrphanPromise and pendingImpliesProgress and successIsReported and methodMatchesSecret and noCancelAfterComplete
}
