# frozen_string_literal: true

require 'spec_helper'

RSpec.describe Projects::GenomesController, feature_category: :source_code_management do
  let_it_be(:project) { create(:project, :private, :repository) }
  let_it_be(:member) { create(:user) }
  let_it_be(:outsider) { create(:user) }

  let(:repo) { project.repository }
  let(:sha) { repo.commit.id }
  let(:graph) { '{"schema":"mechanicus.universal-graph/1"}' }

  before_all do
    project.add_developer(member)
  end

  def get_show(extra_params = {})
    get :show, params: { namespace_id: project.namespace, project_id: project }.merge(extra_params)
  end

  context 'with project read access' do
    before do
      sign_in(member)
      allow(controller).to receive(:repository).and_return(repo)
    end

    it 'rejects a floating ref' do
      get_show(commit: 'main')

      expect(response).to have_gitlab_http_status(:not_found)
    end

    it 'rejects a commit outside branch and tag ancestry' do
      allow(repo).to receive(:branch_names_contains).with(sha, limit: 1).and_return([])
      allow(repo).to receive(:tag_names_contains).with(sha, limit: 1).and_return([])
      expect(repo).not_to receive(:blob_at).with(sha, described_class::GRAPH_PATH, anything)

      get_show(commit: sha)

      expect(response).to have_gitlab_http_status(:not_found)
    end

    it 'opens the graph at a project commit' do
      allow(repo).to receive(:branch_names_contains).with(sha, limit: 1).and_return(['master'])
      blob = instance_double(Gitlab::Git::Blob, mode: '100644', truncated?: false,
        size: graph.bytesize, binary_in_repo?: false, data: graph)
      allow(repo).to receive(:blob_at).with(sha, described_class::GRAPH_PATH,
        limit: described_class::GRAPH_LIMIT + 1).and_return(blob)

      get_show(commit: sha)

      expect(response).to have_gitlab_http_status(:ok)
      expect(assigns(:genome_json)).to eq(graph)
    end

    it 'does not display a symlink as a genome' do
      blob = instance_double(Gitlab::Git::Blob, mode: '120000')
      allow(repo).to receive(:blob_at).with(sha, described_class::GRAPH_PATH,
        limit: described_class::GRAPH_LIMIT + 1).and_return(blob)

      get_show

      expect(response).to have_gitlab_http_status(:ok)
      expect(assigns(:genome_graph_unavailable)).to be(true)
      expect(assigns(:genome_json)).to be_nil
    end
  end

  it 'does not expose a private project to an outsider' do
    sign_in(outsider)

    get_show

    expect(response).to have_gitlab_http_status(:not_found)
  end
end
