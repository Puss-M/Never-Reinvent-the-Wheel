# Captured-candidate ranking comparison

Development fixtures, not a held-out test. Same GitHub candidates per case, frozen at capture time. Stars descending approximates a familiar popularity sort, **not GitHub Best Match**; ties use repository name, missing stars sort last. nrtw uses its displayed leaderboard (not its gated primary recommendation). A hit is an exact owner/repo for qualified labels, or an exact repository basename for unqualified labels, ignoring case. Without an acceptable label, retrieval is unscored. Existing labels may omit valid alternatives. Neither ranker can recover uncaptured results.

| Metric | nrtw | Stars | nrtw wins / losses / ties |
|---|---:|---:|---|
| Top-1 | 7/11 | 8/11 | 1 / 2 / 8 |
| Hit@3 | 10/11 | 11/11 | 0 / 1 / 10 |

Decision abstentions on this subset: nrtw 0/13; stars: not applicable (ranks, never decides). This does not measure retrieval recall or live-market superiority.

| Case | Pool | nrtw top three | Stars top three | nrtw 1/3 | Stars 1/3 |
|---|---:|---|---|---|---|
| auth | 8 | goauthentik/authentik, a466350665/smart-sso, logto-io/logto | goauthentik/authentik, apache/casbin, ory/hydra | ✓ / ✓ | ✓ / ✓ |
| billing | 8 | meteroid-oss/meteroid, openmeterio/openmeter, getlago/lago | getlago/lago, polarsource/polar, flexprice/flexprice | ✗ / ✓ | ✓ / ✓ |
| doc-extraction | 8 | firecrawl/pdf-inspector, CatchTheTornado/text-extract-api, ahmedkhemiri95/PDFs-TextExtract | PaddlePaddle/PaddleOCR, opendatalab/MinerU, opendataloader-project/opendataloader-pdf | ✓ / ✓ | ✓ / ✓ |
| feature-flags | 8 | growthbook/growthbook, bucketeer-io/bucketeer, featurevisor/featurevisor | Flagsmith/flagsmith, growthbook/growthbook, flippercloud/flipper | ✓ / ✓ | ✓ / ✓ |
| fulltext-search | 8 | meilisearch/meilisearch, typesense/typesense, typesense/firestore-typesense-search | meilisearch/meilisearch, typesense/typesense, xerj-org/xerj | ✓ / ✓ | ✓ / ✓ |
| instrument-converter | 8 | Music-and-Culture-Technology-Lab/omnizart, hapijs/lab, oomol-lab/pdf-craft | oomol-lab/pdf-craft, Music-and-Culture-Technology-Lab/omnizart, trallnag/prometheus-fastapi-instrumentator | unscored | unscored |
| job-queue | 8 | triggerdotdev/trigger.dev, Arcenox-co/TickerQ, jobrunr/jobrunr | triggerdotdev/trigger.dev, resque/resque, jamesmh/coravel | ✓ / ✓ | ✓ / ✓ |
| markdown-editor | 10 | froala/wysiwyg-editor, vriteio/andesine, toeverything/blocksuite | Textualize/rich, ckeditor/ckeditor5, toeverything/blocksuite | ✓ / ✓ | ✗ / ✓ |
| rate-limiter | 8 | express-rate-limit/express-rate-limit, animir/node-rate-limiter-flexible, jacob-pro/actix-extensible-rate-limit | animir/node-rate-limiter-flexible, express-rate-limit/express-rate-limit, sethvargo/go-limiter | ✓ / ✓ | ✓ / ✓ |
| screenshot-renamer | 8 | ozgrozer/ai-renamer, junedomingo/react-native-rename, jlevy/repren | google-gemini/gemini-cli, microsoft/playwright-cli, rorkai/App-Store-Connect-CLI | unscored | unscored |
| segmentation | 10 | yatengLG/ISAT_with_segment_anything, souvikmajumder26/Land-Cover-Semantic-Segmentation-PyTorch, tianrun-chen/SAM-Adapter-PyTorch | ultralytics/ultralytics, facebookresearch/sam2, IDEA-Research/detrex | ✗ / ✗ | ✓ / ✓ |
| speech-to-text | 8 | linto-ai/whisper-timestamped, ahmetoner/whisper-asr-webservice, m-bain/whisperX | debpalash/VoiceStudio, Zackriya-Solutions/meetily, m-bain/whisperX | ✗ / ✓ | ✗ / ✓ |
| vector-db | 8 | xerj-org/xerj, qdrant/qdrant, vearch/vearch | meilisearch/meilisearch, qdrant/qdrant, xerj-org/xerj | ✗ / ✓ | ✗ / ✓ |
