# R02 verification

Tested content at GenesisGit commit b338c49d3538ae22b134d01fd2dd7bd875c83b0f.
Node.js 22.16.0, local isolated test run: 16 passed, 0 failed.
Command: `node --test genesis/*.test.mjs` (from repository root).

The local test directory was reconstructed from connector-returned sources; all six file Git blob hashes match the corresponding repository blobs:
- editor-session.mjs: 13c74baa11b0582a9cec2cc0b042df73f6de0c00
- editor-session.test.mjs: 080824696886248b6f55f590927c01fd7cdef721
- adamantium-session.mjs: 4b7dfe0d59fea353372b78f104b054870a8bfe78
- adamantium-session.test.mjs: c68b70df12766af226ecd6166ce5f95373f6d984
- vendor/adamantium/editor-projection.mjs: 3abfe623dcfd7b7646046fff119d51e970609428
- vendor/adamantium/LICENSE: feaf1c9f38c97552ffd55dbf00177445808b8d25

The first local attempt lacked the license file; after reconstructing the exact upstream license and verifying its Git blob, all 16 cases passed. The repository already contained the exact license.

R02 replaces the stub projection in the integrated entrypoint with the actual pinned upstream provider. It does not mount Adamantium Node's UI or validate GitLab project permissions, and it does not enable writes, execution, or deployment. The upstream projection PR is still a draft; independent review and canonical schema validation are required before promotion.
