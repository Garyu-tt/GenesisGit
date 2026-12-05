# P0 GitLab build tool inventory

On the intended disposable host, run from the candidate checkout:

```sh
python3 -B genesis/p0_toolchain_inventory.py
```

The tool reports the exact commit, its Ruby, Node, Yarn and Bundler pins and
whether those command names resolve on PATH. Exit 1 means a command is missing;
exit 2 means the pins could not be read. Exit 0 is only an inventory pass;
verify installed versions separately. The standalone Node CI pin is not the
GitLab web build pin.

The tool does not execute the dependency commands, install anything, check
PostgreSQL, Redis, Gitaly, Rails or Workhorse, or contact a host. It cannot
replace the [GitLab browser and restart checks](P0-WEB-ACCEPTANCE.md).
