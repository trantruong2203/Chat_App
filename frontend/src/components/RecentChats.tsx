import { Avatar, Input, type GetProps, Badge, Tooltip } from 'antd';
import React, { useContext, useEffect, useState, useMemo, memo } from 'react';
import { SearchOutlined, UserAddOutlined, UsergroupAddOutlined } from '@ant-design/icons';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../stores/store';
import { ContextAuth } from '../contexts/AuthContext';
import type { Message, ChatGroup, UserResponse } from '../interface/UserResponse';
import { getObjectById } from '../services/respone';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';
import { fetchLastMessagesByUserIdThunk } from '../features/messages/messageThunks';
import { Socket } from 'socket.io-client';

dayjs.extend(relativeTime);
dayjs.locale('vi');

type SearchProps = GetProps<typeof Input.Search>;

const { Search } = Input;

const onSearch: SearchProps['onSearch'] = (value, _e, info) => console.log(info?.source, value);

interface OnlineUser {
    userId: string;
    user: UserResponse;
}

interface RecentChatsProps {
    setIsAddFriendModalOpen: (isAddFriendModalOpen: boolean) => void;
    setIsAddGroupModalOpen: (isAddGroupModalOpen: boolean) => void;
    selectedMessage: Message | null;
    lastMessages: Message[];
    setHandleLastMess: (handleLastMess: Message | null) => void;
    socket: Socket | null;
    onlineUsers: OnlineUser[];
}

const RecentChats = memo(({ setIsAddFriendModalOpen, setIsAddGroupModalOpen, selectedMessage, lastMessages, setHandleLastMess, socket, onlineUsers }: RecentChatsProps): React.ReactElement => {

    const { items } = useSelector((state: RootState) => state.user);
    const { accountLogin } = useContext(ContextAuth);

    // Performance: Memoize currentUserId lookup (O(1) after first computation)
    const currentUserId = useMemo(() => {
        return getObjectById(items, accountLogin?.email ?? '')?.id;
    }, [items, accountLogin?.email]);

    const chatGroup = useSelector((state: RootState) => state.chatGroup.items as ChatGroup[]);
    const dispatch = useDispatch<AppDispatch>();
    const [unreadMessages, setUnreadMessages] = useState<Set<string>>(new Set());

    // Performance: Memoize users and groups into Maps for O(1) lookups in the render loop
    const userMap = useMemo(() => {
        const map = new Map<number, UserResponse>();
        items.forEach(user => map.set(user.id, user));
        return map;
    }, [items]);

    const groupMap = useMemo(() => {
        const map = new Map<number, ChatGroup>();
        chatGroup.forEach(group => map.set(group.id, group));
        return map;
    }, [chatGroup]);

    // Performance: Memoize online user IDs in a Set for O(1) membership checks
    const onlineUserIdsSet = useMemo(() => {
        const set = new Set<number>();
        onlineUsers.forEach(ou => {
            if (ou.user && ou.user.id) {
                set.add(ou.user.id);
            }
        });
        return set;
    }, [onlineUsers]);

    // Performance: Pre-calculate selected conversation key to avoid redundant work in the loop
    const selectedConversationKey = useMemo(() => {
        if (!selectedMessage) return null;
        if (selectedMessage.groupid) {
            return `group-${selectedMessage.groupid}`;
        } else {
            const partnerId = selectedMessage.senderid === currentUserId ? selectedMessage.receiverid : selectedMessage.senderid;
            return `user-${currentUserId}-${partnerId}`;
        }
    }, [selectedMessage, currentUserId]);

    useEffect(() => {
      if (!accountLogin || !currentUserId) return;
      dispatch(fetchLastMessagesByUserIdThunk(currentUserId));
    }, [accountLogin, currentUserId, dispatch]);

    useEffect(() => {
        if (!socket || !currentUserId) return;

        const handleReceiveMessage = (newMessage: Message) => {
            if (newMessage.senderid === currentUserId || newMessage.receiverid === currentUserId || newMessage.groupid) {
                dispatch(fetchLastMessagesByUserIdThunk(currentUserId));
                
                if (newMessage.senderid !== currentUserId) {
                    const conversationKey = newMessage.groupid 
                        ? `group-${newMessage.groupid}` 
                        : `user-${newMessage.senderid}-${newMessage.receiverid}`;
                    setUnreadMessages(prev => new Set(prev).add(conversationKey));
                }
            }
        };

        socket.on('receiveMessage', handleReceiveMessage);

        return () => {
            socket.off('receiveMessage', handleReceiveMessage);
        };
    }, [socket, currentUserId, dispatch]);


    const getChatPartnerName = (message: Message): string | undefined => {
        if (message.groupid) {
            const group = groupMap.get(message.groupid);
            return group?.name;
        }
        const partnerId = message.receiverid === currentUserId ? message.senderid : message.receiverid;
        return partnerId ? userMap.get(partnerId)?.username : undefined;
    }

    const getChatPartnerAvatar = (message: Message): string | undefined => {
        if (message.groupid) {
            const group = groupMap.get(message.groupid);
            return group?.avatar;
        }
        const partnerId = message.receiverid === currentUserId ? message.senderid : message.receiverid;
        return partnerId ? userMap.get(partnerId)?.avatar : undefined;
    }

    const isUserOnline = (message: Message): boolean => {
        const partnerId = message.receiverid === currentUserId ? message.senderid : message.receiverid;
        return partnerId ? onlineUserIdsSet.has(partnerId) : false;
    };

    return (
        <div className="recent-chats-container" style={{
            padding: '0',
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            width: '320px',
            background: 'var(--yahoo-bg)',
            borderRight: '1px solid var(--yahoo-border)',
            minWidth: '280px'
        }}>
            <div style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: '10px',
                alignItems: 'center',
                padding: '16px',
                borderBottom: '1px solid var(--yahoo-border)',
                background: 'var(--yahoo-bg)'
            }}>
                <Search
                    placeholder="Tìm kiếm cuộc trò chuyện..."
                    allowClear
                    onSearch={onSearch}
                    prefix={<SearchOutlined style={{ color: 'var(--yahoo-text-secondary)' }} />}
                    style={{
                        width: '100%',
                    }}
                />
                <div style={{
                    display: 'flex',
                    flexDirection: 'row',
                    gap: '8px'
                }}>
                    <Tooltip title="Thêm bạn bè">
                        <div className="icon-btn" style={{
                            cursor: 'pointer',
                            fontSize: '18px',
                            color: 'var(--yahoo-text-secondary)',
                            padding: '8px',
                            borderRadius: '6px',
                            transition: 'all 0.2s ease'
                        }}>
                            <UserAddOutlined onClick={() => setIsAddFriendModalOpen(true)} />
                        </div>
                    </Tooltip>
                    <Tooltip title="Tạo nhóm">
                        <div className="icon-btn" style={{
                            cursor: 'pointer',
                            fontSize: '18px',
                            color: 'var(--yahoo-text-secondary)',
                            padding: '8px',
                            borderRadius: '6px',
                            transition: 'all 0.2s ease'
                        }}>
                            <UsergroupAddOutlined onClick={() => setIsAddGroupModalOpen(true)} />
                        </div>
                    </Tooltip>
                </div>
            </div>

            <div style={{
                display: 'flex',
                flexDirection: 'column',
                overflow: 'auto',
                height: '100%',
                background: 'var(--yahoo-bg)'
            }}>
                {lastMessages.map((message: Message) => {
                    // Performance: Efficiently determine if this conversation is selected using pre-calculated key
                    const partnerId = message.receiverid === currentUserId ? message.senderid : message.receiverid;
                    const conversationKey = message.groupid 
                        ? `group-${message.groupid}` 
                        : `user-${message.senderid}-${message.receiverid}`;

                    const currentSelectionKey = message.groupid
                        ? `group-${message.groupid}`
                        : `user-${currentUserId}-${partnerId}`;

                    const isSelected = selectedConversationKey === currentSelectionKey;

                    const hasUnreadMessage = unreadMessages.has(conversationKey);

                    return (
                        <div key={`${message.groupid ? `group-${message.groupid}` : `user-${message.senderid}-${message.receiverid}`}-${message.sentat}`} style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0px'
                        }}
                            onClick={() => {
                                setHandleLastMess(message);
                                setUnreadMessages(prev => {
                                    const newSet = new Set(prev);
                                    newSet.delete(conversationKey);
                                    return newSet;
                                });
                            }}
                        >
                            <div style={{
                                display: 'flex',
                                padding: '12px 16px',
                                backgroundColor: isSelected ? 'var(--yahoo-bg-secondary)' : 'var(--yahoo-bg)',
                                cursor: 'pointer',
                                borderBottom: '1px solid var(--yahoo-border)',
                                transition: 'all 0.2s ease',
                                borderLeft: isSelected ? '3px solid var(--yahoo-primary)' : '3px solid transparent'
                            }}
                                className={`chat-item ${isSelected ? 'selected' : ''}`}
                            >
                                <Badge dot color={isUserOnline(message) ? 'var(--yahoo-success)' : 'var(--yahoo-text-secondary)'} offset={[-5, 35]}>
                                    <Avatar
                                        size={42}
                                        icon={<SearchOutlined />}
                                        src={getChatPartnerAvatar(message)}
                                        style={{
                                            backgroundColor: 'var(--yahoo-bg-secondary)',
                                            border: '2px solid var(--yahoo-border)'
                                        }}
                                    />
                                </Badge>
                                <div style={{ marginLeft: '12px', flex: 1, overflow: 'hidden' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ 
                                            fontWeight: hasUnreadMessage ? '600' : '500', 
                                            color: hasUnreadMessage ? 'var(--yahoo-text)' : 'var(--yahoo-text-secondary)',
                                            fontSize: '14px'
                                        }}>
                                            {getChatPartnerName(message)}
                                        </span>
                                        <span style={{ 
                                            fontSize: '11px', 
                                            color: 'var(--yahoo-text-secondary)',
                                            fontWeight: hasUnreadMessage ? '500' : '400'
                                        }}>
                                            {dayjs(message.sentat).utcOffset(7).fromNow()}
                                        </span>
                                    </div>
                                    <div style={{
                                        fontSize: '13px',
                                        color: hasUnreadMessage ? 'var(--yahoo-text)' : 'var(--yahoo-text-secondary)',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        marginTop: '4px',
                                        fontWeight: hasUnreadMessage ? '500' : '400'
                                    }}>
                                        {message.content}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
});

export default RecentChats;