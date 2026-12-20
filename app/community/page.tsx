
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/app/lib/supabase";
import styles from "./community.module.css";

type PostType = "general" | "service" | "portfolio";
type FeedFilter = "all" | PostType;

type Author = {
  id: string;
  full_name: string | null;
  role: string | null;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  skills: string | null;
  category: string | null;
  country: string | null;
  location: string | null;
  website_url: string | null;
  linkedin_url: string | null;
  github_url: string | null;
};

type Media = {
  id: string;
  post_id: string;
  file_path: string;
  media_type: string;
  alt_text: string | null;
};

type Comment = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author?: Author;
};

type CommunityPost = {
  id: string;
  user_id: string;
  post_type: PostType;
  title: string | null;
  content: string;
  created_at: string;
  comments_enabled: boolean;
  author?: Author;
  media: Media[];
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
};

const POST_TYPES: {
  value: PostType;
  label: string;
  description: string;
}[] = [
  {
    value: "general",
    label: "General post",
    description: "Share an update, question or discussion.",
  },
  {
    value: "service",
    label: "Promote a service",
    description: "Advertise your skills, services or business.",
  },
  {
    value: "portfolio",
    label: "Portfolio showcase",
    description: "Show completed projects and examples of your work.",
  },
];

function formatTime(date: string) {
  const timestamp = new Date(date).getTime();
  const hours = Math.max(0, Math.floor((Date.now() - timestamp) / 3600000));

  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;

  return new Date(date).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getPostTypeLabel(type: PostType) {
  if (type === "service") return "Service promotion";
  if (type === "portfolio") return "Portfolio showcase";
  return "General discussion";
}

const COMMUNITY_HERO_VIDEOS = [
  "/videos-optimized/freelancer.mp4",
  "/videos-optimized/cad-engineering.mp4",
  "/videos-optimized/graphic-design.mp4",
  "/videos-optimized/collaboration.mp4",
];

function getInitials(name?: string | null) {
  if (!name?.trim()) return "FH";

  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function CommunityPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState("");
  const [authLoading, setAuthLoading] = useState(true);

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [filter, setFilter] = useState<FeedFilter>("all");
  const [search, setSearch] = useState("");

  const [postType, setPostType] = useState<PostType>("general");
  const [postTitle, setPostTitle] = useState("");
  const [postContent, setPostContent] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [publishing, setPublishing] = useState(false);

  const [expandedComments, setExpandedComments] = useState<string[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, Comment[]>
  >({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>(
    {}
  );
  const [commentLoading, setCommentLoading] = useState<string | null>(null);

  const loadAuth = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setUserRole("");
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("role, suspended")
        .eq("id", user.id)
        .maybeSingle();

      if (error) throw error;

      setUserId(user.id);
      setUserRole(
        profile?.suspended === true ? "suspended" : profile?.role || ""
      );
    } catch (error) {
      console.error("Community authentication error:", error);
      setUserId(null);
      setUserRole("");
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    try {
      const { data: postRows, error: postError } = await supabase
        .from("community_posts")
        .select(
          "id, user_id, post_type, title, content, created_at, comments_enabled"
        )
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(40);

      if (postError) throw postError;

      const rows = (postRows || []) as Omit<
        CommunityPost,
        | "author"
        | "media"
        | "like_count"
        | "comment_count"
        | "liked_by_me"
      >[];

      if (rows.length === 0) {
        setPosts([]);
        setLoading(false);
        return;
      }

      const postIds = rows.map((post) => post.id);
      const authorIds = [...new Set(rows.map((post) => post.user_id))];

      const [
        { data: authors, error: authorError },
        { data: mediaRows, error: mediaError },
        { data: likes, error: likesError },
        { data: comments, error: commentsError },
      ] = await Promise.all([
        supabase
          .from("community_public_profiles")
          .select(
            "id, full_name, role, avatar_url, headline, bio, skills, category, country, location, website_url, linkedin_url, github_url"
          )
          .in("id", authorIds),

        supabase
          .from("community_post_media")
          .select("id, post_id, file_path, media_type, alt_text")
          .in("post_id", postIds),

        supabase
          .from("community_likes")
          .select("id, post_id, user_id")
          .in("post_id", postIds),

        supabase
          .from("community_comments")
          .select("id, post_id")
          .in("post_id", postIds)
          .eq("status", "published"),
      ]);

      if (authorError) throw authorError;
      if (mediaError) throw mediaError;
      if (likesError) throw likesError;
      if (commentsError) throw commentsError;

      const authorMap = new Map<string, Author>(
        ((authors || []) as Author[]).map((author) => [author.id, author])
      );

      const mediaMap = new Map<string, Media[]>();
      (mediaRows || []).forEach((media) => {
        const list = mediaMap.get(media.post_id) || [];
        list.push(media as Media);
        mediaMap.set(media.post_id, list);
      });

      const likeRows = likes || [];
      const commentRows = comments || [];

      const loadedPosts: CommunityPost[] = rows.map((post) => {
        const postLikes = likeRows.filter((like) => like.post_id === post.id);

        return {
          ...post,
          author: authorMap.get(post.user_id),
          media: mediaMap.get(post.id) || [],
          like_count: postLikes.length,
          comment_count: commentRows.filter(
            (comment) => comment.post_id === post.id
          ).length,
          liked_by_me: !!userId && postLikes.some(
            (like) => like.user_id === userId
          ),
        };
      });

      setPosts(loadedPosts);
    } catch (error) {
      console.error("Community feed loading error:", error);
      setErrorMessage(
        "We couldn't load the Community feed. Please refresh and try again."
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadAuth();
  }, [loadAuth]);

  useEffect(() => {
    if (!authLoading) {
      void loadFeed();
    }
  }, [authLoading, loadFeed]);

  const visiblePosts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return posts.filter((post) => {
      const matchesType = filter === "all" || post.post_type === filter;
      const matchesSearch =
        !query ||
        `${post.title || ""} ${post.content} ${
          post.author?.full_name || ""
        } ${post.author?.headline || ""} ${
          post.author?.skills || ""
        }`.toLowerCase().includes(query);

      return matchesType && matchesSearch;
    });
  }, [posts, filter, search]);

  const publishPost = async () => {
    setErrorMessage("");
    setSuccessMessage("");

    if (!userId) {
      setErrorMessage("Please log in to publish a Community post.");
      return;
    }

    if (!["client", "freelancer"].includes(userRole)) {
      setErrorMessage(
        "Only active client and freelancer accounts can publish posts."
      );
      return;
    }

    if (!postContent.trim()) {
      setErrorMessage("Please write something before publishing.");
      return;
    }

    if (postContent.trim().length > 5000) {
      setErrorMessage("Your post must be 5,000 characters or fewer.");
      return;
    }

    if (postTitle.trim().length > 150) {
      setErrorMessage("Your title must be 150 characters or fewer.");
      return;
    }

    if (selectedFiles.length > 4) {
      setErrorMessage("You can attach a maximum of four images.");
      return;
    }

    const invalidFile = selectedFiles.find(
      (file) =>
        !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
          file.type
        ) || file.size > 10 * 1024 * 1024
    );

    if (invalidFile) {
      setErrorMessage(
        "Images must be JPEG, PNG, WebP or GIF and no larger than 10 MB each."
      );
      return;
    }

    setPublishing(true);

    let createdPostId: string | null = null;

    try {
      const { data: createdPost, error: createError } = await supabase
        .from("community_posts")
        .insert({
          user_id: userId,
          post_type: postType,
          title: postTitle.trim() || null,
          content: postContent.trim(),
          status: "published",
        })
        .select("id")
        .single();

      if (createError) throw createError;

      createdPostId = createdPost.id;

      const mediaRecords: {
        post_id: string;
        user_id: string;
        file_path: string;
        media_type: string;
      }[] = [];

      for (const file of selectedFiles) {
        const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `${userId}/${createdPost.id}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("community-media")
          .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type,
          });

        if (uploadError) throw uploadError;

        mediaRecords.push({
          post_id: createdPost.id,
          user_id: userId,
          file_path: filePath,
          media_type: "image",
        });
      }

      if (mediaRecords.length > 0) {
        const { error: mediaInsertError } = await supabase
          .from("community_post_media")
          .insert(mediaRecords);

        if (mediaInsertError) throw mediaInsertError;
      }

      setPostTitle("");
      setPostContent("");
      setSelectedFiles([]);
      setPostType("general");

      setSuccessMessage("Your post has been published!");
      await loadFeed();
    } catch (error) {
      console.error("Community post publishing error:", error);

      if (createdPostId) {
        setErrorMessage(
          "Your post was created, but its media or final setup failed. Please check the feed before trying again."
        );
      } else {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Unable to publish your post. Please try again."
        );
      }
    } finally {
      setPublishing(false);
    }
  };

  const toggleLike = async (post: CommunityPost) => {
    if (!userId) {
      setErrorMessage("Please log in to like a post.");
      return;
    }

    if (!["client", "freelancer"].includes(userRole)) {
      setErrorMessage("Your account cannot interact with Community posts.");
      return;
    }

    const previousLiked = post.liked_by_me;

    setPosts((current) =>
      current.map((item) =>
        item.id === post.id
          ? {
              ...item,
              liked_by_me: !previousLiked,
              like_count: Math.max(
                0,
                item.like_count + (previousLiked ? -1 : 1)
              ),
            }
          : item
      )
    );

    const result = previousLiked
      ? await supabase
          .from("community_likes")
          .delete()
          .eq("post_id", post.id)
          .eq("user_id", userId)
      : await supabase.from("community_likes").insert({
          post_id: post.id,
          user_id: userId,
        });

    if (result.error) {
      console.error("Community like error:", result.error);
      setErrorMessage(result.error.message);
      await loadFeed();
    }
  };

  const loadComments = async (postId: string) => {
    if (expandedComments.includes(postId)) {
      setExpandedComments((current) =>
        current.filter((id) => id !== postId)
      );
      return;
    }

    setExpandedComments((current) => [...current, postId]);

    if (commentsByPost[postId]) return;

    const { data, error } = await supabase
      .from("community_comments")
      .select("id, post_id, user_id, content, created_at")
      .eq("post_id", postId)
      .eq("status", "published")
      .order("created_at", { ascending: true })
      .limit(50);

    if (error) {
      setErrorMessage("Unable to load comments.");
      return;
    }

    const commentRows = (data || []) as Comment[];
    const ids = [...new Set(commentRows.map((comment) => comment.user_id))];

    let authors: Author[] = [];

    if (ids.length > 0) {
      const { data: authorRows } = await supabase
        .from("community_public_profiles")
        .select("id, full_name, role, avatar_url, headline")
        .in("id", ids);

      authors = (authorRows || []) as Author[];
    }

    const authorMap = new Map(authors.map((author) => [author.id, author]));

    setCommentsByPost((current) => ({
      ...current,
      [postId]: commentRows.map((comment) => ({
        ...comment,
        author: authorMap.get(comment.user_id),
      })),
    }));
  };

  const submitComment = async (postId: string) => {
    if (!userId) {
      setErrorMessage("Please log in to comment.");
      return;
    }

    if (!["client", "freelancer"].includes(userRole)) {
      setErrorMessage("Your account cannot comment on Community posts.");
      return;
    }

    const content = (commentInputs[postId] || "").trim();
    if (!content) return;

    setCommentLoading(postId);

    const { error } = await supabase.from("community_comments").insert({
      post_id: postId,
      user_id: userId,
      content,
      status: "published",
    });

    if (error) {
      setErrorMessage(error.message);
    } else {
      setCommentInputs((current) => ({ ...current, [postId]: "" }));
      setCommentsByPost((current) => ({
        ...current,
        [postId]: [
          ...(current[postId] || []),
          {
            id: crypto.randomUUID(),
            post_id: postId,
            user_id: userId,
            content,
            created_at: new Date().toISOString(),
          },
        ],
      }));

      setPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? { ...post, comment_count: post.comment_count + 1 }
            : post
        )
      );

      await loadComments(postId);
    }

    setCommentLoading(null);
  };

  const selectedType = POST_TYPES.find((type) => type.value === postType)!;

  const [activeHeroVideo, setActiveHeroVideo] = useState(0);
  const [previousHeroVideo, setPreviousHeroVideo] = useState<number | null>(null);
  const [heroVideoTransitioning, setHeroVideoTransitioning] = useState(false);

  useEffect(() => {
    let finishTransitionTimer: number | undefined;

    const sceneTimer = window.setTimeout(() => {
      setPreviousHeroVideo(activeHeroVideo);
      setActiveHeroVideo((current) => (current + 1) % COMMUNITY_HERO_VIDEOS.length);
      setHeroVideoTransitioning(true);

      finishTransitionTimer = window.setTimeout(() => {
        setHeroVideoTransitioning(false);
        setPreviousHeroVideo(null);
      }, 2200);
    }, 10000);

    return () => {
      window.clearTimeout(sceneTimer);
      if (finishTransitionTimer) window.clearTimeout(finishTransitionTimer);
    };
  }, [activeHeroVideo]);

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroVideoLayer} aria-hidden="true">
          {previousHeroVideo !== null && heroVideoTransitioning && (
            <video
              key={`previous-community-${previousHeroVideo}`}
              className={`${styles.heroVideo} ${styles.heroVideoLeaving}`}
              src={COMMUNITY_HERO_VIDEOS[previousHeroVideo]}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
            />
          )}
          <video
            key={`active-community-${activeHeroVideo}`}
            className={`${styles.heroVideo} ${styles.heroVideoActive}`}
            src={COMMUNITY_HERO_VIDEOS[activeHeroVideo]}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
          />
          <div className={styles.heroVideoOverlay} />
        </div>
        <div className={styles.heroGlow} />
        <div className={styles.heroContent}>
          <span className={styles.eyebrow}>FREELANCE HUB SA | COMMUNITY</span>
          <h1>Freelance Hub <span>Community</span></h1>
          <p>
            Connect with professionals, share your work, promote your services
            and discover opportunities across South Africa.
          </p>
          <div className={styles.heroActions}>
            <a href="#community-feed" className={styles.heroButton}>
              Explore the community <span>→</span>
            </a>
            {!userId && (
              <Link href="/register" className={styles.heroSecondary}>
                Join the community
              </Link>
            )}
          </div>
        </div>
        <div className={styles.heroMark} aria-hidden="true">
          <span>FH</span>
          <i />
          <i />
          <i />
        </div>
      </section>

      <div className={styles.layout}>
        <aside className={styles.leftColumn}>
          <section className={styles.sideCard}>
            <div className={styles.sideIcon}>✦</div>
            <h2>A space to grow</h2>
            <p>
              Build your professional presence, meet potential clients and
              learn from other members.
            </p>
            <div className={styles.sideDivider} />
            <a href="#community-feed">Explore posts <span>→</span></a>
            <a href="#community-composer">Share your work <span>→</span></a>
          </section>

          <section className={styles.sideCard}>
            <h3>Community guidelines</h3>
            <ul className={styles.guidelines}>
              <li>Be professional and respectful.</li>
              <li>Share genuine work and services.</li>
              <li>Protect your personal information.</li>
              <li>Report suspicious or misleading posts.</li>
            </ul>
            <Link href="/safety" className={styles.guidelineLink}>
              Read Trust & Safety →
            </Link>
          </section>
        </aside>

        <section className={styles.feedColumn} id="community-feed">
          <section className={styles.composer} id="community-composer">
            <div className={styles.composerHeading}>
              <div>
                <span className={styles.eyebrow}>YOUR COMMUNITY</span>
                <h2>Share something valuable</h2>
              </div>
              <span className={styles.composerSpark}>✦</span>
            </div>

            {!authLoading && userId && (
              <div className={styles.signedInNote}>
                You're signed in as a {userRole || "member"}.
              </div>
            )}

            {!userId ? (
              <div className={styles.loginPrompt}>
                <p>Join the conversation. Sign in to publish, like and comment.</p>
                <div>
                  <Link href="/login" className={styles.primaryButton}>Login</Link>
                  <Link href="/register" className={styles.secondaryButton}>Create account</Link>
                </div>
              </div>
            ) : userRole === "suspended" ? (
              <p className={styles.notice}>
                Your account is currently restricted from Community activity.
              </p>
            ) : !["client", "freelancer"].includes(userRole) ? (
              <p className={styles.notice}>
                Community publishing is available to active client and freelancer accounts.
              </p>
            ) : (
              <div className={styles.composerForm}>
                <div className={styles.typeChoices}>
                  {POST_TYPES.map((type) => (
                    <button
                      key={type.value}
                      type="button"
                      className={`${styles.typeChoice} ${
                        postType === type.value ? styles.typeChoiceActive : ""
                      }`}
                      onClick={() => setPostType(type.value)}
                    >
                      <span>
                        {type.value === "general"
                          ? "💬"
                          : type.value === "service"
                            ? "✦"
                            : "▧"}
                      </span>
                      {type.label}
                    </button>
                  ))}
                </div>

                <p className={styles.typeDescription}>{selectedType.description}</p>

                <input
                  className={styles.titleInput}
                  value={postTitle}
                  onChange={(event) => setPostTitle(event.target.value)}
                  placeholder="Add a title (optional)"
                  maxLength={150}
                />

                <textarea
                  className={styles.postTextarea}
                  value={postContent}
                  onChange={(event) => setPostContent(event.target.value)}
                  placeholder="What would you like to share with the community?"
                  rows={5}
                  maxLength={5000}
                />

                <div className={styles.composerBottom}>
                  <label className={styles.attachButton}>
                    <span>＋</span> Add images
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      onChange={(event) =>
                        setSelectedFiles(
                          Array.from(event.target.files || []).slice(0, 4)
                        )
                      }
                    />
                  </label>
                  <span className={styles.characterCount}>
                    {postContent.length}/5000
                  </span>
                </div>

                {selectedFiles.length > 0 && (
                  <div className={styles.selectedFiles}>
                    {selectedFiles.map((file, index) => (
                      <span key={`${file.name}-${index}`}>
                        {file.name}
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedFiles((current) =>
                              current.filter((_, i) => i !== index)
                            )
                          }
                          aria-label={`Remove ${file.name}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className={styles.publishRow}>
                  <span>Be constructive. Build connections.</span>
                  <button
                    type="button"
                    className={styles.publishButton}
                    disabled={publishing || !postContent.trim()}
                    onClick={publishPost}
                  >
                    {publishing ? "Publishing..." : "Publish post"}
                    {!publishing && <span>→</span>}
                  </button>
                </div>
              </div>
            )}
          </section>

          {errorMessage && (
            <div className={styles.errorMessage} role="alert">
              {errorMessage}
              <button onClick={() => setErrorMessage("")} aria-label="Dismiss">×</button>
            </div>
          )}

          {successMessage && (
            <div className={styles.successMessage} role="status">
              {successMessage}
              <button onClick={() => setSuccessMessage("")} aria-label="Dismiss">×</button>
            </div>
          )}

          <div className={styles.feedHeader}>
            <div>
              <span className={styles.eyebrow}>DISCOVER</span>
              <h2>Community feed</h2>
            </div>
            <span className={styles.postCount}>
              {visiblePosts.length} {visiblePosts.length === 1 ? "post" : "posts"}
            </span>
          </div>

          <div className={styles.feedTools}>
            <div className={styles.filters}>
              {[
                { value: "all", label: "All posts" },
                { value: "general", label: "Discussions" },
                { value: "service", label: "Services" },
                { value: "portfolio", label: "Portfolio" },
              ].map((item) => (
                <button
                  type="button"
                  key={item.value}
                  className={filter === item.value ? styles.filterActive : ""}
                  onClick={() => setFilter(item.value as FeedFilter)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <input
              className={styles.searchInput}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search the community..."
              aria-label="Search community posts"
            />
          </div>

          {loading ? (
            <div className={styles.loadingList}>
              {[1, 2, 3].map((item) => (
                <div className={styles.loadingCard} key={item}>
                  <div className={styles.loadingLine} />
                  <div className={styles.loadingLineShort} />
                  <div className={styles.loadingBlock} />
                  <div className={styles.loadingLine} />
                </div>
              ))}
            </div>
          ) : errorMessage && posts.length === 0 ? (
            <div className={styles.emptyState}>
              <span>⚠</span>
              <h3>Community feed unavailable</h3>
              <p>Please refresh the page and try again.</p>
              <button onClick={() => void loadFeed()}>Try again</button>
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className={styles.emptyState}>
              <span>✦</span>
              <h3>{posts.length === 0 ? "Be the first to share" : "No matching posts"}</h3>
              <p>
                {posts.length === 0
                  ? "The Community is ready for its first post. Share an update, promote a service or showcase your work."
                  : "Try a different search or feed filter."}
              </p>
              {posts.length > 0 && (
                <button
                  onClick={() => {
                    setFilter("all");
                    setSearch("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className={styles.postList}>
              {visiblePosts.map((post) => {
                const author = post.author;
                const isOwnPost = userId === post.user_id;

                return (
                  <article className={styles.postCard} key={post.id}>
                    <div className={styles.postTop}>
                      <div className={styles.author}>
                        {author?.avatar_url ? (
                          <img
                            className={styles.avatar}
                            src={author.avatar_url}
                            alt={author.full_name || "Community member"}
                          />
                        ) : (
                          <div className={styles.avatarFallback}>
                            {getInitials(author?.full_name)}
                          </div>
                        )}

                        <div className={styles.authorInfo}>
                          <strong>{author?.full_name || "Community member"}</strong>
                          <span>
                            {author?.headline ||
                              (author?.role === "freelancer"
                                ? "Freelancer"
                                : author?.role === "client"
                                  ? "Client"
                                  : "Community member")}
                          </span>
                          <small>
                            {formatTime(post.created_at)}
                            {author?.location ? ` · ${author.location}` : ""}
                          </small>
                        </div>
                      </div>

                      <span className={styles.postTypeBadge}>
                        {getPostTypeLabel(post.post_type)}
                      </span>
                    </div>

                    {post.title && <h3 className={styles.postTitle}>{post.title}</h3>}

                    <p className={styles.postContent}>{post.content}</p>

                    {post.media.length > 0 && (
                      <div
                        className={`${styles.postImages} ${
                          post.media.length === 1 ? styles.singleImage : ""
                        }`}
                      >
                        {post.media.map((media) => {
                          const { data } = supabase.storage
                            .from("community-media")
                            .getPublicUrl(media.file_path);

                          return (
                            <a
                              key={media.id}
                              href={data.publicUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <img
                                src={data.publicUrl}
                                alt={media.alt_text || "Community post image"}
                                loading="lazy"
                              />
                            </a>
                          );
                        })}
                      </div>
                    )}

                    <div className={styles.postStats}>
                      <span>{post.like_count} likes</span>
                      <button
                        type="button"
                        onClick={() => void loadComments(post.id)}
                      >
                        {post.comment_count} comments
                      </button>
                    </div>

                    <div className={styles.postActions}>
                      <button
                        type="button"
                        className={post.liked_by_me ? styles.liked : ""}
                        onClick={() => void toggleLike(post)}
                      >
                        <span>{post.liked_by_me ? "♥" : "♡"}</span>
                        {post.liked_by_me ? "Liked" : "Like"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void loadComments(post.id)}
                      >
                        <span>▢</span>
                        Comment
                      </button>
                      {isOwnPost && (
                        <span className={styles.ownPostLabel}>Your post</span>
                      )}
                    </div>

                    {expandedComments.includes(post.id) && (
                      <div className={styles.commentsPanel}>
                        <div className={styles.commentsHeading}>Comments</div>

                        {(commentsByPost[post.id] || []).map((comment) => (
                          <div className={styles.comment} key={comment.id}>
                            <div className={styles.commentAvatar}>
                              {getInitials(comment.author?.full_name)}
                            </div>
                            <div className={styles.commentBody}>
                              <strong>
                                {comment.author?.full_name || "Community member"}
                              </strong>
                              <p>{comment.content}</p>
                              <small>{formatTime(comment.created_at)}</small>
                            </div>
                          </div>
                        ))}

                        {userId && ["client", "freelancer"].includes(userRole) ? (
                          <form
                            className={styles.commentForm}
                            onSubmit={(event) => {
                              event.preventDefault();
                              void submitComment(post.id);
                            }}
                          >
                            <input
                              value={commentInputs[post.id] || ""}
                              onChange={(event) =>
                                setCommentInputs((current) => ({
                                  ...current,
                                  [post.id]: event.target.value,
                                }))
                              }
                              placeholder="Write a comment..."
                              maxLength={2000}
                            />
                            <button
                              type="submit"
                              disabled={
                                commentLoading === post.id ||
                                !(commentInputs[post.id] || "").trim()
                              }
                            >
                              {commentLoading === post.id ? "..." : "Send"}
                            </button>
                          </form>
                        ) : !userId ? (
                          <p className={styles.commentLogin}>
                            <Link href="/login">Log in</Link> to join the discussion.
                          </p>
                        ) : null}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className={styles.rightColumn}>
          <section className={styles.sideCard}>
            <div className={styles.sideIcon}>◎</div>
            <h3>Make your work visible</h3>
            <p>
              Share what you do, show your results and help potential clients
              understand the value you bring.
            </p>
            <a href="#community-composer">Create a post <span>→</span></a>
          </section>

          <section className={styles.sideCard}>
            <h3>Explore Freelance Hub SA</h3>
            <div className={styles.quickLinks}>
              <Link href="/freelancers">Find freelancers <span>→</span></Link>
              <Link href="/search">Browse opportunities <span>→</span></Link>
              <Link href="/about">About the platform <span>→</span></Link>
              <Link href="/safety">Trust & Safety <span>→</span></Link>
            </div>
          </section>

          <div className={styles.communityNote}>
            <span>✦</span>
            <p>
              A stronger freelance community starts with sharing knowledge,
              supporting one another and doing great work.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}