# Decision Tree / Random Forest Disposition

**Status:** deferred from the initial Product 003 release  
**Decision date:** 2026-12-06  
**Owner:** Product 003 engineering

## Decision

`decision_tree` and `random_forest` are not implemented in the initial release. They remain reserved names in the public model-family registry, but the training engine rejects them explicitly. `richards` is deferred for the same reason: it is listed by the target registry but has no fitted implementation.

The initial scope is served by mean baseline, linear, ridge, polynomial and Gompertz/logistic growth models. Tree ensembles do not add a scientifically justified capability for the current dataset sizes and do not justify a new dependency or an unvalidated hyperparameter surface.

## Why defer

- No approved requirement depends on a non-parametric tree model.
- Small user datasets cannot support credible out-of-bag or nested cross-validation claims.
- Feature importance and partial-dependence outputs would need their own validation and uncertainty policy.
- A random forest implementation would add a new runtime dependency and a larger artifact/runtime contract.
- Shipping trees as `user_fitted` without validation would create a misleading impression of scientific capability.

## Guardrail

`trainPredictionModel` rejects `decision_tree`, `random_forest` and `richards` with an explicit invalid result. The workspace does not expose them. Registry names alone do not imply support.

## Revisit conditions

A future release may implement them only with:

1. an approved product requirement and acceptance criteria;
2. deterministic seeds and documented hyperparameters;
3. nested or repeated held-out validation appropriate to the dataset size;
4. feature-importance and uncertainty limitations documented;
5. a tested artifact payload contract and import/export integrity policy;
6. no production-eligibility claim without independent validation.
