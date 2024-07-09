NODE ?= node
PORT ?= 4173
RUN ?= evidence/campaign
SMOKE ?= runs/smoke
UI ?= runs/ui

.PHONY: bootstrap doctor start build test ui-test demo score-oracle solve exhaustive-replay bench acceptance verify negative-controls inspect-tree docs release

bootstrap: doctor
	$(NODE) tools/build.mjs

doctor:
	$(NODE) tools/doctor.mjs

start:
	PORT=$(PORT) $(NODE) tools/serve.mjs

build:
	$(NODE) tools/build.mjs

test:
	$(NODE) --test test/*.test.mjs

ui-test:
	$(NODE) tools/ui-test.mjs $(UI)

demo:
	$(NODE) tools/demo.mjs

score-oracle:
	$(NODE) tools/check-oracle.mjs

solve:
	$(NODE) tools/solve.mjs $(ARGS)

exhaustive-replay:
	$(NODE) tools/verify.mjs $(RUN)

bench:
	$(NODE) tools/campaign.mjs full $(RUN)

acceptance: test score-oracle
	$(NODE) tools/campaign.mjs full $(RUN)
	$(NODE) tools/verify.mjs $(RUN)

verify:
	$(NODE) tools/verify.mjs $(RUN)

negative-controls:
	$(NODE) tools/negative-controls.mjs $(SMOKE)

inspect-tree:
	$(NODE) tools/inspect-tree.mjs $(RUN) $(ARGS)

docs:
	$(NODE) tools/check-docs.mjs

release:
	$(NODE) tools/release.mjs $(RUN)
