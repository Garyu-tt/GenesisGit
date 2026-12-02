# frozen_string_literal: true

# Read-only genome workbench. Neural execution is delegated to a separate runner.
class Projects::GenomesController < Projects::ApplicationController
  GRAPH_PATH = 'connectome/graph.json'
  GRAPH_LIMIT = 256.kilobytes

  before_action :authorize_read_code!

  feature_category :source_code_management
  urgency :low, [:show]

  def show
    response.headers['Cache-Control'] = 'no-store'
    requested_sha = params[:commit]
    return render_404 if !requested_sha.nil? && !valid_sha?(requested_sha)

    @genome_commit = repository.commit(requested_sha)
    return render_404 if requested_sha && (@genome_commit&.id != requested_sha || !reachable_commit?(requested_sha))
    return unless @genome_commit

    blob = repository.blob_at(@genome_commit.id, GRAPH_PATH, limit: GRAPH_LIMIT + 1)
    return unless blob

    unless blob.mode == '100644' && !blob.truncated? && blob.size <= GRAPH_LIMIT && !blob.binary_in_repo?
      @genome_graph_unavailable = true
      return
    end

    @genome_json = blob.data
  end

  private

  def reachable_commit?(sha)
    repository.branch_names_contains(sha, limit: 1).any? || repository.tag_names_contains(sha, limit: 1).any?
  end

  def valid_sha?(value)
    value.is_a?(String) && value.match?(/\A[0-9a-f]{40}\z/)
  end
end
