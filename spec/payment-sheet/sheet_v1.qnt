// stripe-payment-sheet spec draft v1 (a direct formalization of the public page's description)
// Transitions not described in the spec are interpreted as "do not happen (ignored)".
module sheet_v1 {
  type Phase = Idle | Loading | Ready | LoadFailed | Presented | Confirming | Completed

  type Confirm = { gen: int, method: str, kind: str }

  pure val MAX_GEN = 3

  var phase: Phase
  var gen: int                 // initialization generation
  var secretKind: str          // "none" | "pi" | "seti" (prefix of intent-client-secret)
  var intentType: str          // "payment" | "setup" (intent-type attribute)
  var inits: Set[int]          // initialization processes in flight
  var confirms: Set[Confirm]   // confirmPayment / confirmSetup calls in flight
  var resolver: bool           // whether a function that resolves the present() Promise is held
  var orphans: int             // number of present() Promises that lost their means of resolution
  var stripeSucceeded: int     // number of confirmations that succeeded on the Stripe side
  var completedEmitted: int    // number of times paymentSheetCompleted was emitted
  var failedEmitted: int       // number of times paymentSheetFailed was emitted
  var mismatchConfirm: bool    // whether a confirm method that does not match the secret kind was called

  action init = all {
    phase' = Idle, gen' = 0, secretKind' = "none", intentType' = "payment",
    inits' = Set(), confirms' = Set(), resolver' = false, orphans' = 0,
    stripeSucceeded' = 0, completedEmitted' = 0, failedEmitted' = 0, mismatchConfirm' = false,
  }

  // Set or change the intent-client-secret attribute (spec: go to loading from any state)
  action setSecret = {
    nondet k = Set("pi", "seti").oneOf()
    all {
      gen < MAX_GEN,
      gen' = gen + 1, secretKind' = k, inits' = inits.union(Set(gen + 1)), phase' = Loading,
      intentType' = intentType, confirms' = confirms, resolver' = resolver, orphans' = orphans,
      stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted,
      failedEmitted' = failedEmitted, mismatchConfirm' = mismatchConfirm,
    }
  }

  // Change the intent-type attribute
  action setIntentType = {
    nondet t = Set("payment", "setup").oneOf()
    all {
      intentType' = t,
      phase' = phase, gen' = gen, secretKind' = secretKind, inits' = inits, confirms' = confirms,
      resolver' = resolver, orphans' = orphans, stripeSucceeded' = stripeSucceeded,
      completedEmitted' = completedEmitted, failedEmitted' = failedEmitted, mismatchConfirm' = mismatchConfirm,
    }
  }

  // Initialization completes (results from stale generations are discarded)
  action loadResult = {
    nondet g = inits.oneOf()
    nondet ok = Set(true, false).oneOf()
    all {
      inits.size() > 0,
      inits' = inits.exclude(Set(g)),
      phase' = if (g == gen and phase == Loading) (if (ok) Ready else LoadFailed) else phase,
      gen' = gen, secretKind' = secretKind, intentType' = intentType, confirms' = confirms,
      resolver' = resolver, orphans' = orphans, stripeSucceeded' = stripeSucceeded,
      completedEmitted' = completedEmitted, failedEmitted' = failedEmitted, mismatchConfirm' = mismatchConfirm,
    }
  }

  // present() (spec: ready -> presented; behavior in other states is undefined, so no transition)
  action present = all {
    resolver' = true,
    orphans' = if (resolver) orphans + 1 else orphans,   // overwriting the resolver function
    phase' = if (phase == Ready) Presented else phase,
    gen' = gen, secretKind' = secretKind, intentType' = intentType, inits' = inits, confirms' = confirms,
    stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted,
    failedEmitted' = failedEmitted, mismatchConfirm' = mismatchConfirm,
  }

  // Set the open attribute to true
  action openAttr = all {
    phase == Ready, phase' = Presented,
    gen' = gen, secretKind' = secretKind, intentType' = intentType, inits' = inits, confirms' = confirms,
    resolver' = resolver, orphans' = orphans, stripeSucceeded' = stripeSucceeded,
    completedEmitted' = completedEmitted, failedEmitted' = failedEmitted, mismatchConfirm' = mismatchConfirm,
  }

  // Close operation (close button / ESC / open=false / dismiss()). Spec: presented -> ready with Canceled
  action close = all {
    phase == Presented, phase' = Ready, resolver' = false,
    gen' = gen, secretKind' = secretKind, intentType' = intentType, inits' = inits, confirms' = confirms,
    orphans' = orphans, stripeSucceeded' = stripeSucceeded, completedEmitted' = completedEmitted,
    failedEmitted' = failedEmitted, mismatchConfirm' = mismatchConfirm,
  }

  // Submit. Calls confirmPayment / confirmSetup according to intent-type
  action submit = all {
    phase == Presented, phase' = Confirming,
    confirms' = confirms.union(Set({ gen: gen, method: intentType, kind: secretKind })),
    mismatchConfirm' = (mismatchConfirm or ((intentType == "payment") != (secretKind == "pi"))),
    gen' = gen, secretKind' = secretKind, intentType' = intentType, inits' = inits,
    resolver' = resolver, orphans' = orphans, stripeSucceeded' = stripeSucceeded,
    completedEmitted' = completedEmitted, failedEmitted' = failedEmitted,
  }

  // Result of the confirmation. If the method and the secret kind do not match, Stripe returns an error
  action confirmResult = {
    nondet c = confirms.oneOf()
    nondet approved = Set(true, false).oneOf()   // false = a retryable error such as a declined card
    val success = approved and ((c.method == "payment") == (c.kind == "pi"))
    val current = phase == Confirming and c.gen == gen
    all {
      confirms.size() > 0,
      confirms' = confirms.exclude(Set(c)),
      stripeSucceeded' = if (success) stripeSucceeded + 1 else stripeSucceeded,
      // Spec: confirming -> completed / confirming -> presented. Handling of stale confirmation results is undefined, so they are ignored
      phase' = if (current) (if (success) Completed else Presented) else phase,
      completedEmitted' = if (current and success) completedEmitted + 1 else completedEmitted,
      resolver' = if (current and success) false else resolver,
      gen' = gen, secretKind' = secretKind, intentType' = intentType, inits' = inits,
      orphans' = orphans, failedEmitted' = failedEmitted, mismatchConfirm' = mismatchConfirm,
    }
  }

  action step = any { setSecret, setIntentType, loadResult, present, openAttr, close, submit, confirmResult }

  // ---- Properties to uphold ----
  // Property 1: the present() Promise never loses its means of resolution
  val noOrphanPromise = orphans == 0
  // Property 2: if a Promise is awaiting resolution, the sheet is presented or confirming (otherwise it waits forever)
  val pendingImpliesVisible = resolver implies (phase == Presented or phase == Confirming)
  // Property 3: every confirmation that succeeds on the Stripe side is reported as Completed
  val successIsReported = stripeSucceeded == completedEmitted
  // Property 4: only the confirm method matching the secret kind is called
  val methodMatchesSecret = not(mismatchConfirm)
  // Reachability check: whether Failed is ever emitted (if this keeps holding, Failed is unreachable)
  val failedNeverEmitted = failedEmitted == 0
}
