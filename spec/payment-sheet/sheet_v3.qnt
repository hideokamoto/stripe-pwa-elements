// stripe-payment-sheet spec v3 (v2 plus Checkout Session)
// Changes from v2:
//  - The secret comes from two attributes: intent-client-secret and checkout-session-client-secret
//  - If both are set, checkout-session-client-secret is used (same as stripe-payment-element)
//  - The format of a Checkout Session secret is not inspected (Stripe does not publish the format). Confirmation uses checkout's confirm
//  - Strengthened property 4 to "only the confirm method determined by the attributes is called"
//  - Added the reachability check checkoutNeverCompleted (if violated, completion is possible with a Checkout Session too)
//  - Attributes are held by value (including a different secret of the same kind). A change that does not alter the secret in use (a change only to the unused attribute) does nothing
//  - Added property 6 ignoredChangeIsNoop
// Changes in v2 (from v1):
//  - Removed intent-type. The confirm method for an intent is determined from the secret prefix (anything other than pi_ / seti_ is a load failure)
//  - present() holds only one Promise. If called while presented or confirming, it returns the same Promise
//  - present() during loading presents the sheet if loading succeeds, and resolves with Failed if it fails
//  - present() in a state where the sheet cannot be shown (LoadFailed / Completed / Errored) resolves immediately with Failed
//  - Changes to the secret are deferred while confirming (the model disallows changes during confirmation)
//  - If the secret changes while presented, resolve with Canceled, close, and then reload
//  - On a non-retryable error (e.g. the intent is in an unusable state), emit Failed and move to Errored
module sheet_v3 {
  type Phase = Idle | Loading | Ready | LoadFailed | Presented | Confirming | Completed | Errored

  type Confirm = { gen: int, method: str, kind: str }

  pure val MAX_GEN = 3

  // Values that can be set on intent-client-secret ("none" means unset. pi / pi2 are secrets of distinct PaymentIntents)
  pure val INTENT_ATTRS = Set("none", "pi", "pi2", "seti", "other")
  // Values that can be set on checkout-session-client-secret ("none" means unset. cs / cs2 are secrets of distinct Checkout Sessions)
  pure val CHECKOUT_ATTRS = Set("none", "cs", "cs2")

  var phase: Phase
  var gen: int
  var secretKind: str          // "none" | "pi" | "seti" | "other" | "cs" (cs = Checkout Session)
  var intentAttr: str          // value of intent-client-secret (INTENT_ATTRS)
  var checkoutAttr: str        // value of checkout-session-client-secret (CHECKOUT_ATTRS)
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
  var checkoutCompleted: bool  // whether a Checkout Session confirmation has ever completed
  var ignoredChangeDisturbed: bool // whether a reload or cancellation occurred when only the intent side changed while checkout-session-client-secret was kept

  // Determine the kind from the intent value (corresponds to the prefix)
  pure def intentKind(intent: str): str = if (intent == "pi2") "pi" else intent

  // Determine the secret to use from both attributes. checkout-session-client-secret takes precedence
  pure def effectiveSecret(intent: str, checkout: str): str = if (checkout != "none") checkout else intent

  // Determine the secret kind from both attributes
  pure def kindOf(intent: str, checkout: str): str = if (checkout != "none") "cs" else intentKind(intent)

  // Confirm method the implementation chooses from the secret kind
  pure def methodOf(k: str): str =
    if (k == "pi") "payment" else if (k == "seti") "setup" else if (k == "cs") "checkout" else "none"

  // Correct confirm method determined from the attributes alone (written independently of kindOf / methodOf)
  pure def expectedMethod(intent: str, checkout: str): str =
    if (checkout != "none") "checkout" else if (intent == "pi" or intent == "pi2") "payment" else if (intent == "seti") "setup" else "none"

  // Combinations that can succeed on the Stripe side
  pure def stripeAccepts(method: str, k: str): bool =
    (method == "payment" and k == "pi") or (method == "setup" and k == "seti") or (method == "checkout" and k == "cs")

  // Secret kinds that may proceed to loading (only an unknown intent prefix is a load failure)
  pure def loadable(k: str): bool = k == "pi" or k == "seti" or k == "cs"

  action init = all {
    phase' = Idle, gen' = 0, secretKind' = "none", intentAttr' = "none", checkoutAttr' = "none",
    inits' = Set(), confirms' = Set(),
    pending' = false, wantOpen' = false, created' = 0, resolved' = 0,
    stripeSucceeded' = 0, completedEmitted' = 0, canceledEmitted' = 0, failedEmitted' = 0,
    mismatchConfirm' = false, canceledAfterCompleted' = false, completedGen' = -1, checkoutCompleted' = false,
    ignoredChangeDisturbed' = false,
  }

  action unchangedCounters = all {
    stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted,
    mismatchConfirm' = mismatchConfirm, checkoutCompleted' = checkoutCompleted,
    ignoredChangeDisturbed' = ignoredChangeDisturbed,
  }

  action unchangedAttrs = all { intentAttr' = intentAttr, checkoutAttr' = checkoutAttr }

  // Set or change the secret (either one attribute, or both). Not accepted while confirming (the implementation defers it until confirmation completes)
  // If the secret in use does not change, only the attribute value changes; no reload or cancellation occurs
  action setSecret = {
    nondet ia = INTENT_ATTRS.oneOf()
    nondet ca = CHECKOUT_ATTRS.oneOf()
    val changed = effectiveSecret(ia, ca) != effectiveSecret(intentAttr, checkoutAttr)
    val wasPresented = phase == Presented
    val cancels = changed and wasPresented
    // Is this a change only to the unused side (intent-client-secret while checkout-session-client-secret is set)? Written independently of effectiveSecret
    val ignoredOnly = checkoutAttr != "none" and ca == checkoutAttr
    all {
      gen < MAX_GEN,
      phase != Confirming,
      ia != "none" or ca != "none",
      intentAttr' = ia, checkoutAttr' = ca,
      gen' = if (changed) gen + 1 else gen,
      secretKind' = if (changed) kindOf(ia, ca) else secretKind,
      inits' = if (changed) inits.union(Set(gen + 1)) else inits,
      phase' = if (changed) Loading else phase,
      confirms' = confirms,
      // If presented, resolve with Canceled and close
      pending' = if (cancels) false else pending,
      resolved' = if (cancels and pending) resolved + 1 else resolved,
      canceledEmitted' = if (cancels) canceledEmitted + 1 else canceledEmitted,
      canceledAfterCompleted' = (canceledAfterCompleted or (cancels and completedGen == gen)),
      completedGen' = completedGen,
      wantOpen' = if (cancels) false else wantOpen,
      created' = created, failedEmitted' = failedEmitted,
      stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted,
      mismatchConfirm' = mismatchConfirm, checkoutCompleted' = checkoutCompleted,
      ignoredChangeDisturbed' = (ignoredChangeDisturbed or (ignoredOnly and (changed or cancels))),
    }
  }

  // Initialization completes. If the intent secret's prefix is not pi_ / seti_, it is treated as a failure
  action loadResult = {
    nondet g = inits.oneOf()
    nondet ok0 = Set(true, false).oneOf()
    val ok = ok0 and loadable(secretKind)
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
      unchangedCounters, unchangedAttrs,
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
      unchangedCounters, unchangedAttrs,
    }
  }

  // Set the open attribute to true (does not create a Promise)
  action openAttr = all {
    phase == Ready, phase' = Presented,
    gen' = gen, secretKind' = secretKind, inits' = inits, confirms' = confirms, pending' = pending,
    wantOpen' = wantOpen, created' = created, resolved' = resolved, failedEmitted' = failedEmitted,
    canceledEmitted' = canceledEmitted, canceledAfterCompleted' = canceledAfterCompleted, completedGen' = completedGen,
    unchangedCounters, unchangedAttrs,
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
    unchangedCounters, unchangedAttrs,
  }

  // Submit. The method is determined from the secret kind (the attribute, or the prefix for an intent)
  action submit = all {
    phase == Presented, phase' = Confirming,
    confirms' = confirms.union(Set({ gen: gen, method: methodOf(secretKind), kind: secretKind })),
    mismatchConfirm' = (mismatchConfirm or methodOf(secretKind) != expectedMethod(intentAttr, checkoutAttr)),
    gen' = gen, secretKind' = secretKind, inits' = inits, pending' = pending, wantOpen' = wantOpen,
    created' = created, resolved' = resolved, failedEmitted' = failedEmitted,
    canceledEmitted' = canceledEmitted, canceledAfterCompleted' = canceledAfterCompleted, completedGen' = completedGen,
    stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted, checkoutCompleted' = checkoutCompleted,
    ignoredChangeDisturbed' = ignoredChangeDisturbed,
    unchangedAttrs,
  }

  // Confirmation result: success / retryable error / non-retryable error
  action confirmResult = {
    nondet c = confirms.oneOf()
    nondet outcome = Set("approved", "declined", "fatal").oneOf()
    val success = outcome == "approved" and stripeAccepts(c.method, c.kind)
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
      checkoutCompleted' = (checkoutCompleted or (current and success and c.kind == "cs")),
      ignoredChangeDisturbed' = ignoredChangeDisturbed,
      unchangedAttrs,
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
  // Property 4: only the confirm method determined by the attributes is called (checkout if checkout-session-client-secret is set, otherwise by prefix)
  val methodMatchesSecret = not(mismatchConfirm)
  // Property 5: within the same payment (same generation), Canceled is not emitted after completion
  val noCancelAfterComplete = not(canceledAfterCompleted)
  // Property 6: changing only the unused attribute (intent-client-secret while checkout-session-client-secret is set) does not reload or close an open sheet
  val ignoredChangeIsNoop = not(ignoredChangeDisturbed)
  // For reachability checking (if a violation is found, Failed is reachable)
  val failedNeverEmitted = failedEmitted == 0
  // For reachability checking (if a violation is found, completion is possible with a Checkout Session)
  val checkoutNeverCompleted = not(checkoutCompleted)
  val allProps = noOrphanPromise and pendingImpliesProgress and successIsReported and methodMatchesSecret and noCancelAfterComplete and ignoredChangeIsNoop
}
