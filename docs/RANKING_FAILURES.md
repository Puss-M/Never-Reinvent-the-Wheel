# Why two top results lost to popularity

These are observations from the existing development captures, not a user trial.
See the [paired results](CAPTURED_COMPARISON.md) for the inputs, hits, and denominator.

**Billing: is the label complete?** Meteroid ranks first (fit 95); both OpenMeter
and Lago score 91. All three receive full coverage on the single compound
capability. Meteroid has an exact “usage metering” phrase hit; neither alternative
does. The recorded paths include Meteroid's metering server and subscriptions
UI. The labels accept Lago and OpenMeter but not Meteroid. That is a metric loss;
the capture does not establish that Meteroid fails the requirement. Raising the
star weight would improve this case without resolving the product question.
First label separate requirements for self-hosting, subscription management and
metered charging. Ask reviewers to judge them using upstream evidence with the
rank and popularity hidden, allowing “unknown” rather than inferring support.

**Segmentation: tool fit versus model fit.** The prompt asks for “image
segmentation with promptable masks”; the labels prefer models and toolkits.
The top three all hit the phrase “image segmentation” (fit 92, 92 and 85).
They include an annotation app and a land-cover segmentation project. SAM 2
has full compound capability coverage but no exact phrase hit (fit 72, rank 7);
its inspected files include an image predictor and an automatic mask generator.
This makes product shape and evidence of *promptable* inference worth checking:
a segmentation script alone does not demonstrate a prompt-to-mask interface.
It does not mean annotation apps are universally worse than models.

**Next test, before changing weights:** freeze a new, unseen set of queries
including both model/library and annotation-app needs. Have independent reviewers
label required input/output behavior and acceptable product shape, blind to stars
and ranking. Compare both rankers on that held-out set and publish misses and
unjudged candidates. Neither this analysis nor another run on these 13 captures
is evidence the ranker improved. No scoring weights changed in this experiment.

## Follow-up: an explicit interface requirement, not a segmentation exception

If someone asks for a library or SDK, a candidate describing itself as a
“GUI-only waveform editor” now incurs the same five-point fit penalty as an
existing library/platform conflict. The decision record states the reason.
The rule reads the short description, not README examples; ambiguous desktop
apps, mixed SDK + GUI projects, and requests without a library requirement
receive no new penalty. This is a conservative English heuristic, not an
inspection of runtime APIs. It intentionally misses wording it cannot classify.

Ten synthetic shape examples were committed before implementation: three failed
against the previous scorer and all ten passed afterwards. None of the 13
captured development ideas has the library kind. Re-running the paired
comparison therefore produced the **same file**, including both top-1 losses.
These tests establish a narrow behavior contract; they do not measure
out-of-sample ranking quality.
