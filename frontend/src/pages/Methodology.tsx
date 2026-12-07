import { ArrowRight } from "lucide-react";
import { get, num, pct } from "../api";
import { useApi } from "../useApi";
import { Badge, Card, CardTitle, PageHeader } from "../components/ui";

const PIPELINE = [
  { step: "Collect", detail: "CSV loader · requests + BeautifulSoup scraper · SQLite corpus", ref: "1.2" },
  { step: "Clean", detail: "Regex: HTML, URLs, emails, phone numbers masked with groups", ref: "1.3" },
  { step: "Preprocess", detail: "Tokenise · stop words (negations kept) · lemma / stem · POS", ref: "2.1–2.4" },
  { step: "Represent", detail: "BOW · DTM · TF-IDF · integer encoding + padding · Word2Vec", ref: "2.5–2.7, 3.2, 4.1" },
  { step: "Model", detail: "NB · LR · VADER · LSTM · CNN+LSTM · LSA · LDA · n-gram LM", ref: "3.1, 3.3, 3.4, 4.1" },
  { step: "Serve", detail: "FastAPI JSON API + React dashboard", ref: "—" },
];

const COVERAGE = [
  ["1.1", "Text mining workflow", "The whole pipeline: corpus → preprocess → extract patterns", "Overview"],
  ["1.2", "Data collection", "CSV upload, polite scraper with robots.txt check", "Data studio"],
  ["1.3", "String manipulation, regex", "Metacharacters, groups for phone masking, HTML stripping", "Analyze · Cleaning"],
  ["1.4", "NLP approaches", "Rule-based (VADER) vs statistical (NB, LR) vs deep learning (LSTM)", "Models"],
  ["1.5", "Sequential data", "LSTM reads the review as an ordered sequence", "Models · Training curves"],
  ["1.6", "Corpus (raw vs tagged)", "Raw reviews → POS- and sentiment-tagged corpus in SQLite", "Text explorer"],
  ["2.1–2.4", "Tokenisation, stop words, stemming / lemmatisation, POS", "NLTK pipeline; negation-safe stop list", "Text explorer · Analyze"],
  ["2.5–2.7", "Integer encoding, padding, one-hot", "Frequency-ranked vocabulary, pre-padding to 250", "Analyze · Preprocessing trace"],
  ["3.1", "Language model, n-grams", "Trigram LM from scratch, add-one + interpolation, perplexity", "Autocomplete"],
  ["3.2", "BOW, TF-IDF, cosine", "Slide example reproduced; TF-IDF cosine search", "Similar reviews"],
  ["3.3", "Classification", "Naive Bayes on BOW, logistic regression on TF-IDF", "Models"],
  ["3.4", "LSA and LDA", "Truncated SVD and LDA, coherence sweep over k", "Topics"],
  ["4.1", "Embeddings, LSTM, CNN+LSTM", "Word2Vec CBOW / Skip-gram; two Keras models", "Embeddings · Models"],
];

export default function Methodology() {
  const models = useApi("models", () => get("/models"));
  const topics = useApi("topics", () => get("/topics"));
  const ngram = useApi("ngram", () => get("/ngram"));
  const by = Object.fromEntries((models.data?.table ?? []).map((r: { model: string }) => [r.model, r]));
  const acc = (k: string) => pct(by[k]?.accuracy, 1);
  const sweep = topics.data?.sweep ?? [];
  const bestK = sweep.length ? sweep.reduce((a: { lda_coherence: number }, b: { lda_coherence: number }) => (b.lda_coherence > a.lda_coherence ? b : a)) : null;

  return (
    <>
      <PageHeader eyebrow="Evaluate" title="Methodology"
        description="How ReviewLens is built, which course concept each feature demonstrates, and what the results say." />
      <div className="space-y-6">
        <Card>
          <CardTitle title="Pipeline" subtitle="Every stage is a plain Python module in src/reviewlens/" />
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            {PIPELINE.map((p, i) => (
              <div key={p.step} className="relative rounded-xl border border-line bg-[#fafafb] p-4">
                <div className="flex items-center justify-between">
                  <span className="grid h-6 w-6 place-items-center rounded-md bg-ink text-[12px] font-semibold text-white">{i + 1}</span>
                  <span className="font-mono text-[10.5px] text-subtle">{p.ref}</span>
                </div>
                <div className="mt-3 text-[14px] font-semibold">{p.step}</div>
                <div className="mt-1 text-[12.5px] leading-relaxed text-muted">{p.detail}</div>
                {i < PIPELINE.length - 1 && <ArrowRight className="absolute -right-[15px] top-1/2 z-10 hidden h-4 w-4 -translate-y-1/2 text-subtle xl:block" />}
              </div>
            ))}
          </div>
        </Card>

        {models.data && (
          <Card>
            <CardTitle title="Findings" subtitle="Numbers are read live from the trained artifacts" />
            <div className="grid gap-5 md:grid-cols-2">
              <Finding title="Rule-based vs statistical vs deep learning">
                VADER, a hand-built lexicon with rules, reaches {acc("vader")}. It needs no training data but cannot learn that
                “waste”, “avoid” or “7/10” are strong signals in movie reviews. Learning weights from labelled data lifts Naive Bayes to {acc("naive_bayes")} and
                logistic regression on TF-IDF bigrams to {acc("logreg")}.
              </Finding>
              <Finding title="Did the LSTM beat TF-IDF?">
                {by.lstm ? <>The LSTM scores {acc("lstm")} and CNN+LSTM {acc("cnn_lstm")}, against {acc("logreg")} for logistic regression. IMDB reviews are long and
                  sentiment is mostly carried by individual words and short phrases, which bigram TF-IDF captures directly. The sequence models have to learn embeddings from
                  only {num(models.data.split_sizes?.train)} reviews and see at most {models.data.deep_config?.max_len} tokens, so they {by.lstm.accuracy > by.logreg.accuracy ? "only edge ahead at a much higher training cost" : "do not beat the linear baseline here. Pre-trained embeddings or a transformer would be the next step"}.</>
                  : "Deep models were not trained in this run (TensorFlow is optional)."}
              </Finding>
              <Finding title="LSA vs LDA">
                {bestK && <>The coherence sweep peaks for LDA at k = {bestK.k} (c_v {bestK.lda_coherence.toFixed(3)}). </>}
                LDA topics read as genres and themes (horror, comedy, war, family) because each topic is a probability distribution over words. LSA's first component is just
                “overall frequency”, and later components are signed directions that mix opposite word groups, so they are harder to name.
              </Finding>
              <Finding title="n-gram sparsity">
                {ngram.data && <>With add-one smoothing perplexity rises from {ngram.data.perplexity[0].perplexity.toFixed(0)} (unigram) to {num(Math.round(ngram.data.perplexity[2].perplexity))} (trigram):
                  {" "}most trigrams are never seen, and add-one gives them too much probability. Interpolating trigram, bigram and unigram estimates brings the trigram to {ngram.data.perplexity[2].perplexity_interpolated.toFixed(0)}.</>}
              </Finding>
              <Finding title="Negation handling">
                NLTK's stop-word list contains “not”, “no” and every “n't” form. Removing them turns “not good” into “good”. ReviewLens keeps negations as tokens and adds bigrams, so
                “not worth” and “not good” become strong negative features (see Models → What logistic regression learned).
              </Finding>
              <Finding title="Where models still fail">
                Most errors are reviews that weigh pros against cons, use heavy negation, or are sarcastic (“what a masterpiece of boredom”). A bag of words has no notion of which clause
                wins. Those are exactly the reviews the Analyze view's highlighting makes easy to inspect.
              </Finding>
            </div>
          </Card>
        )}

        <Card pad={false}>
          <div className="border-b border-line px-6 py-4">
            <h2 className="text-[15px] font-semibold">Course coverage</h2>
            <p className="mt-1 text-[13px] text-muted">Chapter 7: NLP and Language Models for Text Mining. 13 sections covered.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="bg-[#fafafb] text-[11.5px] uppercase tracking-wider text-subtle">
                <tr><th className="px-6 py-2.5 font-medium">Section</th><th className="px-3 py-2.5 font-medium">Concept</th><th className="px-3 py-2.5 font-medium">Implementation</th><th className="px-6 py-2.5 font-medium">Where to see it</th></tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {COVERAGE.map(([s, c, impl, where]) => (
                  <tr key={s} className="hover:bg-[#fafafb]">
                    <td className="px-6 py-3 font-mono text-[12px] text-muted">{s}</td>
                    <td className="px-3 py-3 font-medium text-ink">{c}</td>
                    <td className="px-3 py-3 text-ink-2">{impl}</td>
                    <td className="px-6 py-3"><Badge tone="outline">{where}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}

function Finding({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line p-5">
      <div className="mb-2 text-[14px] font-semibold">{title}</div>
      <p className="text-[13.5px] leading-relaxed text-muted">{children}</p>
    </div>
  );
}
