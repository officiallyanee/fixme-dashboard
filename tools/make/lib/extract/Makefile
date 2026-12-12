#/
# @license Apache-2.0
#
# Copyright (c) 2026 The Stdlib Authors.
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#    http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#/

# VARIABLES #

ANNOTATIONS_OUT ?= $(WWW_DIR)/data/annotations.json


# RULES #

#/
# Extracts source annotations into JSON.
#
# @example
# make extract
#/
extract:
	$(QUIET) $(MKDIR_RECURSIVE) "$(WWW_DIR)/data"
	$(QUIET) $(NODE) "$(ROOT_DIR)/bin/extract" --root "$(STDLIB_DIR)" --keywords "$(KEYWORDS)" --out "$(ANNOTATIONS_OUT)"

.PHONY: extract

#/
# Starts a local static HTTP server for previewing the dashboard.
#
# @example
# make serve
#/
serve:
	$(QUIET) $(NODE) "$(ROOT_DIR)/bin/serve" --dir "$(WWW_DIR)" --port "$(PORT)"

.PHONY: serve

#/
# Removes generated annotation data.
#
# @example
# make clean
#/
clean:
	$(QUIET) $(DELETE) $(DELETE_FLAGS) "$(ANNOTATIONS_OUT)"

.PHONY: clean
